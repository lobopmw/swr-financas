import { useEffect, useState, useSyncExternalStore } from 'react'

/* ---------- Service worker: registro e aviso de versão nova ---------- */

let waitingWorker: ServiceWorker | null = null
const updateListeners = new Set<() => void>()

function setWaiting(worker: ServiceWorker | null) {
  waitingWorker = worker
  updateListeners.forEach((l) => l())
}

export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting)
        reg.addEventListener('updatefound', () => {
          const sw = reg.installing
          if (!sw) return
          sw.addEventListener('statechange', () => {
            // Só é "versão nova" se já havia uma versão controlando a página.
            if (sw.state === 'installed' && navigator.serviceWorker.controller) setWaiting(sw)
          })
        })
        // Procura versão nova ao voltar para o app e a cada 30 min.
        const check = () => {
          if (navigator.onLine) void reg.update().catch(() => {})
        }
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') check()
        })
        setInterval(check, 30 * 60 * 1000)
      })
      .catch(() => {})

    let reloading = false
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading || !waitingWorker) return
      reloading = true
      window.location.reload()
    })
  })
}

export function useUpdateAvailable(): { available: boolean; apply: () => void } {
  const available = useSyncExternalStore(
    (cb) => {
      updateListeners.add(cb)
      return () => updateListeners.delete(cb)
    },
    () => waitingWorker !== null,
    () => false,
  )
  return {
    available,
    apply: () => {
      if (waitingWorker) waitingWorker.postMessage('SKIP_WAITING')
      else window.location.reload()
    },
  }
}

export async function checkForWebUpdateNow(): Promise<'available' | 'up_to_date' | 'unsupported'> {
  if (!('serviceWorker' in navigator)) return 'unsupported'
  try {
    const reg = await navigator.serviceWorker.getRegistration('/')
    if (!reg) return 'unsupported'
    await reg.update()
    if (reg.waiting && navigator.serviceWorker.controller) {
      setWaiting(reg.waiting)
      return 'available'
    }
    // Se acabou de começar a instalar, espera brevemente pelo estado installed
    if (reg.installing) {
      const installing = reg.installing
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, 4000)
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' || installing.state === 'redundant') {
            window.clearTimeout(timer)
            resolve()
          }
        })
      })
      if (reg.waiting && navigator.serviceWorker.controller) {
        setWaiting(reg.waiting)
        return 'available'
      }
    }
    return waitingWorker ? 'available' : 'up_to_date'
  } catch {
    return 'unsupported'
  }
}

/* ---------- Conexão ---------- */

export function useOnline(): boolean {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener('online', cb)
      window.addEventListener('offline', cb)
      return () => {
        window.removeEventListener('online', cb)
        window.removeEventListener('offline', cb)
      }
    },
    () => navigator.onLine,
    () => true,
  )
}

/* ---------- Instalação ---------- */

export type InstallPlatform = 'ios-safari' | 'ios-other' | 'android' | 'desktop'

export function detectInstallPlatform(): InstallPlatform {
  const ua = navigator.userAgent || ''
  const isIos = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
  if (isIos) return /crios|fxios|edgios|opios|gsa\//i.test(ua) ? 'ios-other' : 'ios-safari'
  if (/android/i.test(ua)) return 'android'
  return 'desktop'
}

export function isInstalled(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  return nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
const promptListeners = new Set<() => void>()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredPrompt = e as BeforeInstallPromptEvent
    promptListeners.forEach((l) => l())
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    promptListeners.forEach((l) => l())
  })
}

/** Botão "Instalar app" do Chrome/Android (e Chrome/Edge no computador). */
export function useInstallPrompt(): { canPrompt: boolean; prompt: () => Promise<boolean> } {
  const [, force] = useState(0)
  useEffect(() => {
    const l = () => force((n) => n + 1)
    promptListeners.add(l)
    return () => {
      promptListeners.delete(l)
    }
  }, [])
  return {
    canPrompt: deferredPrompt !== null,
    prompt: async () => {
      const ev = deferredPrompt
      if (!ev) return false
      await ev.prompt()
      const choice = await ev.userChoice.catch(() => ({ outcome: 'dismissed' as const }))
      deferredPrompt = null
      promptListeners.forEach((l) => l())
      return choice.outcome === 'accepted'
    },
  }
}
