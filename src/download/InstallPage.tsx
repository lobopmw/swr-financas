import { Apple, Download, Globe, Monitor, ShieldCheck, Smartphone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { QrCode } from '../components/QrCode'
import { SwrLogo } from '../components/SwrLogo'
import { InstallGuide, IosInstallSteps, type PwaAccent } from '../pwa/PwaUi'
import { detectInstallPlatform } from '../pwa/pwa'

const WEB_URL = 'https://financas.swrdev.com.br/'
const APP_PAGE_URL = 'https://financas.swrdev.com.br/app/'
const APK_URL = 'https://github.com/lobopmw/swr-financas-releases/releases/latest/download/swr-financas.apk'
const RELEASE_API = 'https://api.github.com/repos/lobopmw/swr-financas-releases/releases/tags/latest'
const ACCENT: PwaAccent = { btn: 'bg-blue-600 hover:bg-blue-700', text: 'text-blue-400', soft: 'bg-blue-500/15' }

const STEPS = [
  'Toque em "Baixar o app Android" e espere o download terminar.',
  'Abra o arquivo swr-financas.apk (pela notificação ou na pasta Downloads).',
  'Se aparecer "instalação bloqueada", toque em Configurações e ative "Permitir desta fonte" para o navegador. Depois volte e toque em Instalar.',
  'Se o Play Protect avisar, toque em "Mais detalhes" e "Instalar mesmo assim". O app não é da Play Store, por isso o aviso.',
  'Abra o SWR Finanças e entre com a mesma conta da web (ou crie a sua e aguarde a aprovação).',
]

interface ApkInfo {
  sizeBytes: number
  updatedAt: string
  version: string | null
}

async function fetchApkInfo(): Promise<ApkInfo | null> {
  try {
    const resp = await fetch(RELEASE_API, { headers: { Accept: 'application/vnd.github+json' } })
    if (!resp.ok) return null
    const data = await resp.json()
    const assets: Array<{ name?: string; size?: number; updated_at?: string }> =
      Array.isArray(data?.assets) ? data.assets : []
    const apk = assets.find((a) => a?.name === 'swr-financas.apk')
    if (!apk) return null
    // publicar-apk.sh escreve "SWR Finanças <versão> publicada em …" nas notas do release.
    const match = /SWR Finanças (\d+\.\d+\.\d+)/.exec(String(data?.body ?? ''))
    const version = match ? match[1] : null
    return { sizeBytes: Number(apk.size) || 0, updatedAt: apk.updated_at || data.published_at || '', version }
  } catch {
    return null
  }
}

/** Página pública financas.swrdev.com.br/app/: baixar o APK e instalar em cada aparelho. */
export function InstallPage() {
  const [platform] = useState(detectInstallPlatform)
  const [info, setInfo] = useState<ApkInfo | null>(null)
  const isIos = platform === 'ios-safari' || platform === 'ios-other'

  useEffect(() => {
    void fetchApkInfo().then(setInfo)
  }, [])

  const updated = info?.updatedAt ? new Date(info.updatedAt).toLocaleDateString('pt-BR') : null
  const meta = info
    ? [
        'Arquivo APK',
        info.version ? `versão ${info.version}` : null,
        `${(info.sizeBytes / (1024 * 1024)).toFixed(0)} MB`,
        updated ? `atualizado em ${updated}` : null,
      ]
        .filter(Boolean)
        .join(' • ')
    : 'Arquivo APK'

  const ios = (
    <section id="iphone" className="rounded-2xl border border-slate-800 bg-[#0d1424] p-6">
      <h2 className="mb-1 flex items-center gap-2 text-sm font-bold text-white">
        <Apple className="h-4 w-4 text-blue-400" />
        Como instalar no iPhone ou iPad
      </h2>
      <p className="mb-4 text-xs text-slate-400">
        Abra <b className="text-slate-200">financas.swrdev.com.br</b> no <b className="text-slate-200">Safari</b> e siga:
      </p>
      {platform === 'ios-other' ? (
        <InstallGuide appName="SWR Finanças" url={WEB_URL} accent={ACCENT} platform="ios-other" />
      ) : (
        <IosInstallSteps appName="SWR Finanças" accent={ACCENT} />
      )}
      <p className="mt-4 flex items-start gap-2 rounded-xl bg-slate-900/70 px-3 py-2 text-xs text-slate-400">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
        Depois é só abrir pelo ícone. Ele abre em tela cheia, funciona sem internet com a última versão salva e se
        atualiza sozinho.
      </p>
    </section>
  )

  const android = (
    <section className="rounded-2xl border border-slate-800 bg-[#0d1424] p-6">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
        <Smartphone className="h-4 w-4 text-blue-400" />
        Como instalar no Android
      </h2>
      <ol className="space-y-2.5">
        {STEPS.map((step, i) => (
          <li key={i} className="flex gap-3 text-sm text-slate-300">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-500/15 text-xs font-bold text-blue-400">
              {i + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <p className="mt-4 flex items-start gap-2 rounded-xl bg-slate-900/70 px-3 py-2 text-xs text-slate-400">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
        Depois de instalado, o próprio app avisa quando sai versão nova e baixa a atualização (ícone de nuvem no topo).
        Seus dados continuam salvos.
      </p>
    </section>
  )

  const desktop = (
    <section className="rounded-2xl border border-slate-800 bg-[#0d1424] p-6">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
        <Monitor className="h-4 w-4 text-blue-400" />
        Computador
      </h2>
      {platform === 'desktop' ? (
        <div className="flex flex-col items-center gap-3 text-center">
          <QrCode value={APP_PAGE_URL} size={180} />
          <p className="text-xs text-slate-400">Aponte a câmera do celular para abrir esta página nele.</p>
          <div className="w-full border-t border-slate-800 pt-3 text-left">
            <InstallGuide appName="SWR Finanças" url={WEB_URL} accent={ACCENT} platform="desktop" />
          </div>
        </div>
      ) : (
        <p className="text-sm text-slate-300">
          Use pelo navegador. No Chrome ou no Edge, dá para instalar pelo ícone no fim da barra de endereço.
        </p>
      )}
    </section>
  )

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-6 px-5 py-8">
      <header className="flex items-center justify-between">
        <SwrLogo />
        <a href={WEB_URL} className="text-xs font-semibold text-blue-400 hover:underline">
          Usar pela web
        </a>
      </header>

      <section className="rounded-2xl border border-slate-800 bg-[#0d1424] p-6 shadow-xl">
        <h1 className="text-2xl font-extrabold tracking-tight text-white">Baixe o SWR Finanças</h1>
        <p className="mt-1 text-sm text-slate-400">
          Contas do mês, fatura do cartão e alertas de vencimento, sincronizados entre o celular e a web.
        </p>

        {isIos && (
          <p className="mt-4 rounded-xl bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
            No iPhone e no iPad, o SWR Finanças é instalado pelo Safari, sem baixar arquivo. Veja os 3 passos logo abaixo.
          </p>
        )}

        <a
          href={APK_URL}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3.5 text-base font-bold text-white shadow-lg shadow-blue-900/40 transition hover:bg-blue-700"
        >
          <Download className="h-5 w-5" />
          Baixar o app Android
        </a>
        <p className="mt-2 text-center text-xs text-slate-400">{meta}</p>

        <a
          href={WEB_URL}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 py-3 text-sm font-semibold text-slate-200 transition hover:bg-slate-800"
        >
          <Globe className="h-4 w-4" />
          Usar pela web (qualquer aparelho)
        </a>
      </section>

      {isIos ? ios : android}
      {isIos ? android : ios}
      {desktop}

      <footer className="pb-4 text-center text-[11px] text-slate-500">SWR Finanças</footer>
    </main>
  )
}
