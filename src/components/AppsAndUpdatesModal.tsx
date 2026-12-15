import {
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  QrCode,
  RefreshCw,
  ShoppingCart,
  Smartphone,
  SquarePlus,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { QrCode as QrCodeCanvas } from './QrCode'
import { checkForWebUpdateNow, useUpdateAvailable } from '../pwa/pwa'

const FINANCAS_APK_URL =
  'https://github.com/lobopmw/swr-financas-releases/releases/latest/download/swr-financas.apk'
const COMPRAS_APK_URL =
  'https://github.com/lobopmw/swr-compras-releases/releases/latest/download/swr-compras.apk'
const COMPRAS_WEB_URL = 'https://compras.swrdev.com.br/'

interface AppsAndUpdatesModalProps {
  isOpen: boolean
  onClose: () => void
  onOpenInstallPwa: () => void
}

export function AppsAndUpdatesModal({
  isOpen,
  onClose,
  onOpenInstallPwa,
}: AppsAndUpdatesModalProps) {
  const update = useUpdateAvailable()
  const [checking, setChecking] = useState(false)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [showQr, setShowQr] = useState(false)

  if (!isOpen) return null

  async function handleCheckUpdate() {
    if (update.available) {
      update.apply()
      return
    }
    setChecking(true)
    setStatusMsg(null)
    const res = await checkForWebUpdateNow()
    setChecking(false)
    if (res === 'available') {
      setStatusMsg('Nova versão encontrada! Clique em "Aplicar atualização" para recarregar.')
    } else if (res === 'up_to_date') {
      setStatusMsg('Você já está na versão mais recente do SWR Finanças.')
    } else {
      setStatusMsg('Use "Forçar recarga limpa" se quiser recarregar os arquivos do servidor.')
    }
  }

  function handleForceReload() {
    if (typeof caches !== 'undefined') {
      void caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .finally(() => window.location.reload())
    } else {
      window.location.reload()
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-6 shadow-2xl dark:border dark:border-slate-800 dark:bg-slate-900 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Apps & Atualização
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Atualize o sistema ou baixe os aplicativos sem sair desta tela
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4">
          {/* 1. Atualização do App Web / Desktop */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#090f1d]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Atualização do Web / Desktop
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {update.available
                    ? 'Há uma versão nova pronta para aplicar.'
                    : 'Verifique se existe alguma atualização disponível.'}
                </p>
              </div>
              <button
                type="button"
                disabled={checking}
                onClick={() => void handleCheckUpdate()}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white transition disabled:opacity-60 ${
                  update.available
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : 'bg-blue-600 hover:bg-blue-500'
                }`}
              >
                {checking ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                {update.available
                  ? 'Aplicar atualização'
                  : checking
                    ? 'Verificando...'
                    : 'Verificar agora'}
              </button>
            </div>

            {statusMsg && (
              <p className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {statusMsg}
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onOpenInstallPwa()
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <SquarePlus className="h-3.5 w-3.5 text-blue-500" />
                Instalar no PC / iPhone
              </button>
              <button
                type="button"
                onClick={handleForceReload}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                Forçar recarga limpa
              </button>
            </div>
          </div>

          {/* 2. Download direto APK — SWR Finanças */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0d1424]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  SWR Finanças — Android (APK)
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Download direto da versão mais recente, sem trocar de tela.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowQr((v) => !v)}
                  title="Mostrar QR Code para baixar no celular"
                  className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <QrCode className="h-4 w-4" />
                </button>
                <a
                  href={FINANCAS_APK_URL}
                  download
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  Baixar APK
                </a>
              </div>
            </div>

            {showQr && (
              <div className="mt-3 flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#090f1d]">
                <QrCodeCanvas value={FINANCAS_APK_URL} size={156} />
                <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                  Aponte a câmera do celular para baixar o APK direto
                </p>
              </div>
            )}
          </div>

          {/* 3. Ecossistema — SWR Compras */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0d1424]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <ShoppingCart className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">SWR Compras</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Lista de mercado e ofertas sincronizada
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={COMPRAS_WEB_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Abrir Web
                  <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href={COMPRAS_APK_URL}
                  download
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  APK
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
