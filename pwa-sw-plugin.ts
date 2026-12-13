import { createHash } from 'node:crypto'
import type { Plugin } from 'vite'

/**
 * Gera o service worker (sw.js) no build, com a lista exata dos arquivos
 * gerados. Assim o app abre sem internet e cada publicação vira uma
 * versão nova de cache (a antiga é apagada quando a nova assume).
 *
 * Regras do sw.js:
 * - Só arquivos do próprio site entram no cache. Supabase, Edge Functions,
 *   GitHub e qualquer outro endereço vão sempre direto para a rede.
 * - Páginas: tenta a rede primeiro (até 4 s) e, sem sinal, usa a cópia salva.
 * - JS, CSS e imagens com hash no nome: usa a cópia salva (nunca mudam).
 */
export function pwaServiceWorker(options: { cachePrefix: string; extraFiles: string[] }): Plugin {
  return {
    name: 'swr-pwa-service-worker',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const built = Object.keys(bundle)
        .filter((f) => !f.endsWith('.map') && f !== 'sw.js')
        .map((f) => `/${f}`)
      const precache = Array.from(new Set(['/', ...options.extraFiles, ...built])).sort()
      // A versão muda quando muda a lista de arquivos ou o próprio código do sw.js.
      const version = createHash('sha256')
        .update(precache.join('|') + buildServiceWorker('', '', []))
        .digest('hex')
        .slice(0, 12)
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: buildServiceWorker(`${options.cachePrefix}-${version}`, options.cachePrefix, precache),
      })
    },
  }
}

function buildServiceWorker(cacheName: string, prefix: string, precache: string[]): string {
  return `// Gerado no build (pwa-sw-plugin.ts). Não edite à mão.
const CACHE = ${JSON.stringify(cacheName)}
const PREFIX = ${JSON.stringify(prefix + '-')}
const PRECACHE = ${JSON.stringify(precache)}

// Baixa um arquivo e só aceita se veio com conteúdo. Se a CDN devolver um corpo
// vazio (já aconteceu com a página inicial), tenta de novo furando o cache.
// A resposta volta "limpa" (sem marca de redirecionamento), como as páginas exigem.
async function fetchNonEmpty(url, init) {
  const accept = async (resp) => {
    if (!resp.ok) return null
    const body = await resp.blob()
    if (body.size === 0) return null
    return new Response(body, { status: resp.status, statusText: resp.statusText, headers: resp.headers })
  }
  const first = await accept(await fetch(url, init))
  if (first) return first
  const sep = url.includes('?') ? '&' : '?'
  return accept(await fetch(url + sep + '_sw=' + Date.now(), { cache: 'no-store' }))
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(
        PRECACHE.map(async (url) => {
          const resp = await fetchNonEmpty(url, { cache: 'reload' })
          if (!resp) throw new Error('Arquivo vazio ou indisponível: ' + url)
          await cache.put(url, resp)
        }),
      ),
    ),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting()
})

function pageFallback(url) {
  const path = url.pathname.startsWith('/app') ? '/app/' : '/'
  return caches.match(path, { ignoreSearch: true, ignoreVary: true })
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname === '/sw.js') return

  if (req.mode === 'navigate') {
    event.respondWith(
      new Promise((resolve) => {
        let done = false
        const fallback = () => {
          if (done) return
          done = true
          resolve(caches.match(req, { ignoreSearch: true, ignoreVary: true }).then((r) => r || pageFallback(url)).then((r) => r || Response.error()))
        }
        const timer = setTimeout(fallback, 4000)
        fetchNonEmpty(req.url, { cache: 'no-cache', credentials: 'same-origin' })
          .then((resp) => {
            clearTimeout(timer)
            // Página vazia ou com erro: usa a cópia salva em vez de mostrar tela em branco.
            if (!resp) return fallback()
            const copy = resp.clone()
            caches.open(CACHE).then((c) => c.put(req, copy))
            if (!done) {
              done = true
              resolve(resp)
            }
          })
          .catch(() => {
            clearTimeout(timer)
            fallback()
          })
      }),
    )
    return
  }

  event.respondWith(
    caches.match(req, { ignoreVary: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((resp) => {
          if (resp.ok && resp.type === 'basic' && resp.headers.get('content-length') !== '0') {
            const copy = resp.clone()
            caches.open(CACHE).then((c) => c.put(req, copy))
          }
          return resp
        }),
    ),
  )
})
`
}
