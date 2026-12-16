import {
  CheckCircle2,
  Download,
  Loader2,
  QrCode,
  RefreshCw,
  Smartphone,
  SquarePlus,
} from 'lucide-react'
import { useState } from 'react'
import { QrCode as QrCodeCanvas } from './QrCode'
import { checkForWebUpdateNow, useUpdateAvailable } from '../pwa/pwa'

const FINANCAS_APK_URL =
  'https://github.com/lobopmw/swr-financas-releases/releases/latest/download/swr-financas.apk'

interface AppsAndUpdatesViewProps {
  onOpenInstallPwa: () => void
}

export function AppsAndUpdatesView({ onOpenInstallPwa }: AppsAndUpdatesViewProps) {
  const update = useUpdateAvailable()
  const [checking, setChecking] = useState(false)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [showQr, setShowQr] = useState(true)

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
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      {/* 1. Atualização do App Web / Desktop */}
      <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#0d1424]">
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-sky-600 text-white shadow-md shadow-cyan-500/30">
                <RefreshCw className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Atualização do Web / Desktop
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {update.available
                    ? 'Há uma versão nova pronta para aplicar.'
                    : 'Verifique se existe alguma atualização disponível.'}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-[#090f1d]">
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              O SWR Finanças atualiza automaticamente em segundo plano. Clique abaixo para checar na
              hora ou forçar uma recarga limpa caso queira limpar o cache local.
            </p>

            {statusMsg && (
              <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {statusMsg}
              </p>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-slate-200/80 pt-4 dark:border-slate-800">
          <button
            type="button"
            disabled={checking}
            onClick={() => void handleCheckUpdate()}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-md transition disabled:opacity-60 ${
              update.available
                ? 'bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 shadow-emerald-600/30'
                : 'bg-gradient-to-r from-cyan-500 to-sky-600 hover:from-cyan-400 hover:to-sky-500 shadow-cyan-600/30'
            }`}
          >
            {checking ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            {update.available
              ? 'Aplicar atualização'
              : checking
                ? 'Verificando...'
                : 'Verificar agora'}
          </button>

          <button
            type="button"
            onClick={onOpenInstallPwa}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <SquarePlus className="h-3.5 w-3.5 text-cyan-500" />
            Instalar no PC / iPhone
          </button>

          <button
            type="button"
            onClick={handleForceReload}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-medium text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-slate-200"
          >
            Forçar recarga limpa
          </button>
        </div>
      </section>

      {/* 2. Download direto APK — SWR Finanças */}
      <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#0d1424]">
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400 to-cyan-600 text-white shadow-md shadow-teal-500/30">
                <Smartphone className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  SWR Finanças — Android (APK)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Download direto da versão mais recente, sincronizado na nuvem.
                </p>
              </div>
            </div>
          </div>

          {showQr && (
            <div className="flex flex-col items-center rounded-xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-[#090f1d]">
              <div className="rounded-xl bg-white p-2 shadow-xs">
                <QrCodeCanvas value={FINANCAS_APK_URL} size={156} />
              </div>
              <p className="mt-2.5 text-center text-xs text-slate-500 dark:text-slate-400">
                Aponte a câmera do celular para baixar o APK direto
              </p>
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-slate-200/80 pt-4 dark:border-slate-800">
          <a
            href={FINANCAS_APK_URL}
            download
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-cyan-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-teal-600/30 transition hover:from-teal-400 hover:to-cyan-500"
          >
            <Download className="h-4 w-4" />
            Baixar APK agora
          </a>

          <button
            type="button"
            onClick={() => setShowQr((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <QrCode className="h-3.5 w-3.5 text-cyan-500" />
            {showQr ? 'Ocultar QR Code' : 'Mostrar QR Code'}
          </button>
        </div>
      </section>
    </div>
  )
}
