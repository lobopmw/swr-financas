import { Check, Copy, Download, MoreHorizontal, RefreshCw, Share, SquarePlus, WifiOff, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  detectInstallPlatform,
  isInstalled,
  useInstallPrompt,
  useOnline,
  useUpdateAvailable,
  type InstallPlatform,
} from './pwa'

/** Classes da cor de destaque de cada app (Compras verde, Finanças azul). */
export interface PwaAccent {
  btn: string
  text: string
  soft: string
}

/* ---------- Passo a passo ilustrado do iPhone ---------- */

export function IosInstallSteps({ appName, accent }: { appName: string; accent: PwaAccent }) {
  const num = (n: number) => (
    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${accent.soft} ${accent.text}`}>
      {n}
    </span>
  )
  const frame =
    'mt-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[13px] text-slate-700 dark:border-slate-700/80 dark:bg-slate-900/70 dark:text-slate-200'
  return (
    <ol className="space-y-4">
      <li className="flex gap-3">
        {num(1)}
        <div className="min-w-0 flex-1">
          <p className="text-sm text-slate-700 dark:text-slate-200">
            Toque no botão <b>Compartilhar</b> do Safari (o quadrado com a seta para cima).
          </p>
          <div className={`${frame} flex items-center justify-around`} aria-hidden="true">
            <span className="text-slate-400">‹</span>
            <span className="text-slate-400">›</span>
            <span className="rounded-lg bg-blue-500/15 p-1.5 text-blue-600 ring-2 ring-blue-500 dark:text-blue-400">
              <Share className="h-5 w-5" />
            </span>
            <span className="text-slate-400">▭</span>
            <span className="text-slate-400">⧉</span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Não achou? Toque em <MoreHorizontal className="inline h-3.5 w-3.5 align-text-bottom" /> (Mais) e depois em
            Compartilhar.
          </p>
        </div>
      </li>
      <li className="flex gap-3">
        {num(2)}
        <div className="min-w-0 flex-1">
          <p className="text-sm text-slate-700 dark:text-slate-200">
            Role a lista e toque em <b>Adicionar à Tela de Início</b>.
          </p>
          <div className={`${frame} space-y-1.5`} aria-hidden="true">
            <div className="flex items-center justify-between px-1 text-slate-400">
              <span>Copiar</span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-blue-500/10 px-1 py-1 ring-2 ring-blue-500">
              <span className="font-medium">Adicionar à Tela de Início</span>
              <SquarePlus className="h-4.5 w-4.5" />
            </div>
          </div>
        </div>
      </li>
      <li className="flex gap-3">
        {num(3)}
        <div className="min-w-0 flex-1">
          <p className="text-sm text-slate-700 dark:text-slate-200">
            Toque em <b>Adicionar</b>, no canto de cima. Pronto: o ícone do {appName} aparece na tela inicial.
          </p>
          <div className={`${frame} flex items-center justify-between`} aria-hidden="true">
            <span className="text-blue-600 dark:text-blue-400">Cancelar</span>
            <span className="text-xs font-semibold">Adicionar à Tela de Início</span>
            <span className="rounded-md px-1.5 py-0.5 font-bold text-blue-600 ring-2 ring-blue-500 dark:text-blue-400">
              Adicionar
            </span>
          </div>
        </div>
      </li>
    </ol>
  )
}

function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(url).then(() => {
          setCopied(true)
          setTimeout(() => setCopied(false), 2000)
        })
      }}
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-200"
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? 'Copiado' : 'Copiar endereço'}
    </button>
  )
}

/** Conteúdo do guia conforme o aparelho. */
export function InstallGuide({
  appName,
  url,
  accent,
  platform = detectInstallPlatform(),
}: {
  appName: string
  url: string
  accent: PwaAccent
  platform?: InstallPlatform
}) {
  const { canPrompt, prompt } = useInstallPrompt()

  if (isInstalled()) {
    return (
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Você já está usando o {appName} instalado. Ele abre pelo ícone na tela inicial.
      </p>
    )
  }
  if (platform === 'ios-safari') return <IosInstallSteps appName={appName} accent={accent} />
  if (platform === 'ios-other') {
    return (
      <div className="space-y-3 text-sm text-slate-700 dark:text-slate-200">
        <p>
          No iPhone, a instalação é feita pelo <b>Safari</b>. Copie o endereço, abra no Safari e siga os 3 passos:
          Compartilhar → Adicionar à Tela de Início → Adicionar.
        </p>
        <p className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs">{url.replace('https://', '')}</span>
          <CopyLink url={url} />
        </p>
      </div>
    )
  }
  return (
    <div className="space-y-3 text-sm text-slate-700 dark:text-slate-200">
      {canPrompt && (
        <button
          type="button"
          onClick={() => void prompt()}
          className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-white ${accent.btn}`}
        >
          <Download className="h-4 w-4" />
          Instalar app
        </button>
      )}
      {platform === 'android' ? (
        <p>
          {canPrompt ? 'Ou, pelo menu: ' : 'No Chrome: '}toque nos <b>três pontinhos ⋮</b> e depois em{' '}
          <b>Instalar app</b> (ou <b>Adicionar à tela inicial</b>).
        </p>
      ) : (
        <p>
          {canPrompt ? 'Ou, ' : 'No Chrome ou no Edge, '}clique no ícone de instalar no fim da barra de endereço. No
          celular, abra {url.replace('https://', '')} e siga as instruções que aparecem.
        </p>
      )}
    </div>
  )
}

/* ---------- Janela "Instalar no celular" (menu) ---------- */

export function InstallAppModal({
  open,
  onClose,
  appName,
  url,
  accent,
}: {
  open: boolean
  onClose: () => void
  appName: string
  url: string
  accent: PwaAccent
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl dark:border-slate-800 dark:bg-[#0d1424] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Instalar o {appName}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Fica na tela inicial e abre como app, até sem internet.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="h-5 w-5" />
          </button>
        </div>
        <InstallGuide appName={appName} url={url} accent={accent} />
      </div>
    </div>
  )
}

/* ---------- Aviso "Instale na tela de início" (aparece sozinho) ---------- */

export function InstallHint({ appName, url, accent, storageKey }: { appName: string; url: string; accent: PwaAccent; storageKey: string }) {
  const platform = detectInstallPlatform()
  const { canPrompt } = useInstallPrompt()
  const [hidden, setHidden] = useState(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      if (!raw) return false
      if (raw === 'never') return true
      return Date.now() < Number(raw)
    } catch {
      return false
    }
  })
  const [showGuide, setShowGuide] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setReady(true), 2500)
    return () => clearTimeout(t)
  }, [])

  const eligible = !isInstalled() && (platform === 'ios-safari' || platform === 'ios-other' || (platform === 'android' && canPrompt))
  if (hidden || !ready || !eligible) return null

  const dismiss = (forever: boolean) => {
    try {
      localStorage.setItem(storageKey, forever ? 'never' : String(Date.now() + 14 * 24 * 3600 * 1000))
    } catch {
      // ignore
    }
    setHidden(true)
    setShowGuide(false)
  }

  return (
    <>
      <div className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-[45] mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xl dark:border-slate-700 dark:bg-[#0d1424] lg:bottom-5">
        <div className="flex items-start gap-3">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${accent.soft} ${accent.text}`}>
            <SquarePlus className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900 dark:text-white">Instale na tela de início</p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              O {appName} abre como app, em tela cheia e até sem internet.
            </p>
          </div>
          <button type="button" onClick={() => dismiss(false)} aria-label="Fechar" className="-m-1 rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <button type="button" onClick={() => dismiss(true)} className="px-1 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            Não mostrar de novo
          </button>
          <button type="button" onClick={() => setShowGuide(true)} className={`rounded-xl px-4 py-2 text-sm font-bold text-white ${accent.btn}`}>
            {platform === 'android' ? 'Instalar' : 'Ver como'}
          </button>
        </div>
      </div>
      <InstallAppModal open={showGuide} onClose={() => setShowGuide(false)} appName={appName} url={url} accent={accent} />
    </>
  )
}

/* ---------- Sem internet / versão nova ---------- */

export function PwaStatusBanners({ accent }: { accent: PwaAccent }) {
  const online = useOnline()
  const { available, apply } = useUpdateAvailable()
  if (online && !available) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+4.25rem)] z-[60] lg:top-3 flex flex-col items-center gap-2 px-3">
      {!online && (
        <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-slate-900/95 px-3.5 py-1.5 text-xs font-medium text-white shadow-lg ring-1 ring-white/10">
          <WifiOff className="h-3.5 w-3.5 text-amber-400" />
          Sem internet — mostrando a última versão salva
        </div>
      )}
      {available && (
        <div className="pointer-events-auto flex items-center gap-3 rounded-full bg-slate-900/95 py-1.5 pl-3.5 pr-1.5 text-xs font-medium text-white shadow-lg ring-1 ring-white/10">
          Nova versão disponível
          <button type="button" onClick={apply} className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-bold text-white ${accent.btn}`}>
            <RefreshCw className="h-3.5 w-3.5" />
            Atualizar
          </button>
        </div>
      )}
    </div>
  )
}
