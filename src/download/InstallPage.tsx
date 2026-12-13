import { Apple, Download, Globe, Monitor, ShieldCheck, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { SwrLogo } from '../components/SwrLogo'
import { InstallGuide, IosInstallSteps, type PwaAccent } from '../pwa/PwaUi'
import { detectInstallPlatform } from '../pwa/pwa'

const WEB_URL = 'https://financas.swrdev.com.br/'
const APK_URL = 'https://github.com/lobopmw/swr-financas-releases/releases/latest/download/swr-financas.apk'
const ACCENT: PwaAccent = { btn: 'bg-blue-600 hover:bg-blue-700', text: 'text-blue-400', soft: 'bg-blue-500/15' }

/** Página pública financas.swrdev.com.br/app/: como instalar em cada aparelho. */
export function InstallPage() {
  const [platform] = useState(detectInstallPlatform)
  const isIos = platform === 'ios-safari' || platform === 'ios-other'

  const ios = (
    <section className="rounded-2xl border border-slate-800 bg-[#0d1424] p-6">
      <h2 className="mb-1 flex items-center gap-2 text-sm font-bold text-white">
        <Apple className="h-4 w-4 text-blue-400" />
        iPhone ou iPad
      </h2>
      <p className="mb-4 text-xs text-slate-400">
        Abra <b className="text-slate-200">financas.swrdev.com.br</b> no <b className="text-slate-200">Safari</b> e siga:
      </p>
      {platform === 'ios-other' ? (
        <InstallGuide appName="SWR Finanças" url={WEB_URL} accent={ACCENT} platform="ios-other" />
      ) : (
        <IosInstallSteps appName="SWR Finanças" accent={ACCENT} />
      )}
    </section>
  )

  const android = (
    <section className="rounded-2xl border border-slate-800 bg-[#0d1424] p-6">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
        <Smartphone className="h-4 w-4 text-blue-400" />
        Android
      </h2>
      <a
        href={APK_URL}
        className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-blue-700"
      >
        <Download className="h-4 w-4" />
        Baixar o app Android (APK)
      </a>
      <p className="mb-4 text-xs text-slate-400">
        Ao abrir o arquivo, o Android pede para permitir "instalar apps desconhecidos": permita só para o navegador. O app
        usa a mesma conta e os mesmos dados da web. Prefere sem baixar nada? Instale pela web:
      </p>
      {platform === 'android' ? (
        <InstallGuide appName="SWR Finanças" url={WEB_URL} accent={ACCENT} platform="android" />
      ) : (
        <p className="text-sm text-slate-300">
          Abra <b>financas.swrdev.com.br</b> no Chrome, toque nos <b>três pontinhos ⋮</b> e depois em <b>Instalar app</b>{' '}
          (ou <b>Adicionar à tela inicial</b>).
        </p>
      )}
    </section>
  )

  const desktop = (
    <section className="rounded-2xl border border-slate-800 bg-[#0d1424] p-6">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
        <Monitor className="h-4 w-4 text-blue-400" />
        Computador
      </h2>
      {platform === 'desktop' ? (
        <InstallGuide appName="SWR Finanças" url={WEB_URL} accent={ACCENT} platform="desktop" />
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
          Abrir o app
        </a>
      </header>

      <section className="rounded-2xl border border-slate-800 bg-[#0d1424] p-6 shadow-xl">
        <h1 className="text-2xl font-extrabold tracking-tight text-white">Instale o SWR Finanças</h1>
        <p className="mt-1 text-sm text-slate-400">
          Contas do mês, fatura do cartão e alertas de vencimento. Sem baixar arquivo e sem loja de apps: ele fica na
          tela inicial e abre como app.
        </p>
        <a
          href={WEB_URL}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-blue-700"
        >
          <Globe className="h-4 w-4" />
          Abrir o SWR Finanças
        </a>
      </section>

      {isIos ? ios : platform === 'android' ? android : desktop}
      {!isIos && ios}
      {platform !== 'android' && android}
      {platform !== 'desktop' && desktop}

      <p className="flex items-start gap-2 rounded-xl bg-slate-900/70 px-3 py-2 text-xs text-slate-400">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
        Instalado, ele abre em tela cheia, mostra a última versão salva mesmo sem internet e se atualiza sozinho. Depois é
        só entrar ou criar sua conta e aguardar a aprovação.
      </p>

      <footer className="pb-4 text-center text-[11px] text-slate-600">SWR Finanças</footer>
    </main>
  )
}
