export type ActiveViewId =
  | 'dashboard'
  | 'card_statement'
  | 'budgets'
  | 'calendar'
  | 'hidden_expenses'
  | 'debts'
  | 'goals'
  | 'apps'
  | 'settings'

export interface ViewTheme {
  title: string
  /** Gradiente luminoso de página inteira no modo escuro (estilo ElitePaper). */
  pageBgDark: string
  /** Gradiente suave de página inteira no modo claro. */
  pageBgLight: string
  /** Fundo da sidebar com leve matiz da seção ativa (modo escuro). */
  sidebarBgDark: string
  /** Cor da barra de título da janela PWA/navegador (modo escuro). */
  themeColorDark: string
  /** Cor da barra de título da janela PWA/navegador (modo claro). */
  themeColorLight: string
  /** Superfície vidro translúcido dos cards no modo escuro. */
  glassBgDark: string
  /** Borda luminosa sutil dos cards no modo escuro. */
  glassBorderDark: string
  /** Estilo do Hero Card no topo da tela. */
  heroCardClass: string
  /** Bloco quadrado com gradiente e brilho para o ícone do título. */
  heroIconClass: string
  /** Botão principal do Hero Card na cor da tela. */
  ctaClass: string
  /** Item ativo na barra lateral. */
  navActiveClass: string
  /** Caixinha do ícone quando ativo na barra lateral. */
  navIconActiveClass: string
  /** Caixinha do ícone quando inativo na barra lateral. */
  navIconIdleClass: string
}

export const VIEW_THEMES: Record<ActiveViewId, ViewTheme> = {
  dashboard: {
    title: 'Painel financeiro',
    pageBgDark:
      'radial-gradient(ellipse 85% 65% at 52% 18%, rgba(37,99,235,0.44) 0%, rgba(29,78,216,0.20) 45%, rgba(7,12,24,0.96) 85%), linear-gradient(160deg, #070d1f 0%, #0a1633 50%, #050a14 100%)',
    pageBgLight:
      'radial-gradient(ellipse 85% 65% at 50% 0%, rgba(59,130,246,0.20) 0%, rgba(219,234,254,0.45) 50%, #f1f5f9 100%)',
    sidebarBgDark: '#070c19',
    themeColorDark: '#070d1f',
    themeColorLight: '#dbeafe',
    glassBgDark: 'rgba(10, 18, 38, 0.56)',
    glassBorderDark: 'rgba(96, 165, 250, 0.22)',
    heroCardClass:
      'border-blue-200/80 bg-white/75 dark:border-blue-400/25 dark:bg-[#0b1733]/60',
    heroIconClass:
      'bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-lg shadow-blue-500/40',
    ctaClass:
      'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-blue-600/35',
    navActiveClass:
      'bg-blue-500/15 font-semibold text-blue-700 ring-1 ring-blue-500/35 dark:bg-blue-500/18 dark:text-blue-200',
    navIconActiveClass:
      'bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-sm shadow-blue-500/45',
    navIconIdleClass: 'bg-blue-500/12 text-blue-500 dark:bg-blue-500/15 dark:text-blue-400',
  },
  card_statement: {
    title: 'Fatura do Cartão',
    pageBgDark:
      'radial-gradient(ellipse 85% 65% at 52% 18%, rgba(2,132,199,0.46) 0%, rgba(3,105,161,0.22) 45%, rgba(6,15,26,0.96) 85%), linear-gradient(160deg, #061321 0%, #092138 50%, #050c16 100%)',
    pageBgLight:
      'radial-gradient(ellipse 85% 65% at 50% 0%, rgba(14,165,233,0.22) 0%, rgba(224,242,254,0.45) 50%, #f0f9ff 100%)',
    sidebarBgDark: '#060f1a',
    themeColorDark: '#061321',
    themeColorLight: '#e0f2fe',
    glassBgDark: 'rgba(8, 22, 38, 0.56)',
    glassBorderDark: 'rgba(56, 189, 248, 0.24)',
    heroCardClass:
      'border-sky-200/80 bg-white/75 dark:border-sky-400/25 dark:bg-[#091d33]/60',
    heroIconClass:
      'bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-lg shadow-sky-500/40',
    ctaClass:
      'bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 shadow-sky-500/35',
    navActiveClass:
      'bg-sky-500/15 font-semibold text-sky-700 ring-1 ring-sky-500/35 dark:bg-sky-500/18 dark:text-sky-200',
    navIconActiveClass:
      'bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-sm shadow-sky-500/45',
    navIconIdleClass: 'bg-sky-500/12 text-sky-500 dark:bg-sky-500/15 dark:text-sky-400',
  },
  budgets: {
    title: 'Orçamentos',
    pageBgDark:
      'radial-gradient(ellipse 85% 65% at 52% 18%, rgba(5,150,105,0.46) 0%, rgba(4,120,87,0.22) 45%, rgba(4,19,15,0.96) 85%), linear-gradient(160deg, #041410 0%, #06281f 50%, #030e0b 100%)',
    pageBgLight:
      'radial-gradient(ellipse 85% 65% at 50% 0%, rgba(16,185,129,0.20) 0%, rgba(209,250,229,0.45) 50%, #ecfdf5 100%)',
    sidebarBgDark: '#060d0b',
    themeColorDark: '#041410',
    themeColorLight: '#d1fae5',
    glassBgDark: 'rgba(5, 22, 17, 0.56)',
    glassBorderDark: 'rgba(52, 211, 153, 0.24)',
    heroCardClass:
      'border-emerald-200/80 bg-white/75 dark:border-emerald-400/25 dark:bg-[#06221a]/60',
    heroIconClass:
      'bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-lg shadow-emerald-500/40',
    ctaClass:
      'bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 shadow-emerald-500/35',
    navActiveClass:
      'bg-emerald-500/15 font-semibold text-emerald-700 ring-1 ring-emerald-500/35 dark:bg-emerald-500/18 dark:text-emerald-200',
    navIconActiveClass:
      'bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-sm shadow-emerald-500/45',
    navIconIdleClass: 'bg-emerald-500/12 text-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-400',
  },
  calendar: {
    title: 'Calendário de vencimentos',
    pageBgDark:
      'radial-gradient(ellipse 85% 65% at 52% 18%, rgba(217,119,6,0.42) 0%, rgba(180,83,9,0.20) 45%, rgba(20,13,5,0.96) 85%), linear-gradient(160deg, #160f06 0%, #281a08 50%, #0f0a04 100%)',
    pageBgLight:
      'radial-gradient(ellipse 85% 65% at 50% 0%, rgba(245,158,11,0.20) 0%, rgba(254,243,199,0.50) 50%, #fffbeb 100%)',
    sidebarBgDark: '#100c06',
    themeColorDark: '#160f06',
    themeColorLight: '#fef3c7',
    glassBgDark: 'rgba(26, 17, 7, 0.58)',
    glassBorderDark: 'rgba(251, 191, 36, 0.24)',
    heroCardClass:
      'border-amber-200/80 bg-white/75 dark:border-amber-400/25 dark:bg-[#231709]/60',
    heroIconClass:
      'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg shadow-amber-500/40',
    ctaClass:
      'bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 shadow-amber-500/35',
    navActiveClass:
      'bg-amber-500/15 font-semibold text-amber-700 ring-1 ring-amber-500/35 dark:bg-amber-500/18 dark:text-amber-200',
    navIconActiveClass:
      'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm shadow-amber-500/45',
    navIconIdleClass: 'bg-amber-500/12 text-amber-500 dark:bg-amber-500/15 dark:text-amber-400',
  },
  hidden_expenses: {
    title: 'Gastos Ocultos',
    pageBgDark:
      'radial-gradient(ellipse 85% 65% at 52% 18%, rgba(147,51,234,0.48) 0%, rgba(107,33,168,0.24) 45%, rgba(14,7,26,0.96) 85%), linear-gradient(160deg, #10071f 0%, #1e0d3a 50%, #0a0514 100%)',
    pageBgLight:
      'radial-gradient(ellipse 85% 65% at 50% 0%, rgba(168,85,247,0.20) 0%, rgba(243,232,255,0.50) 50%, #faf5ff 100%)',
    sidebarBgDark: '#0b0614',
    themeColorDark: '#10071f',
    themeColorLight: '#f3e8ff',
    glassBgDark: 'rgba(20, 9, 36, 0.58)',
    glassBorderDark: 'rgba(192, 132, 252, 0.26)',
    heroCardClass:
      'border-purple-200/80 bg-white/75 dark:border-purple-400/25 dark:bg-[#1a0d30]/60',
    heroIconClass:
      'bg-gradient-to-br from-purple-500 to-fuchsia-600 text-white shadow-lg shadow-purple-500/45',
    ctaClass:
      'bg-gradient-to-r from-purple-600 to-fuchsia-600 hover:from-purple-500 hover:to-fuchsia-500 shadow-purple-600/35',
    navActiveClass:
      'bg-purple-500/15 font-semibold text-purple-700 ring-1 ring-purple-500/35 dark:bg-purple-500/20 dark:text-purple-200',
    navIconActiveClass:
      'bg-gradient-to-br from-purple-500 to-fuchsia-600 text-white shadow-sm shadow-purple-500/45',
    navIconIdleClass: 'bg-purple-500/12 text-purple-500 dark:bg-purple-500/15 dark:text-purple-400',
  },
  debts: {
    title: 'Quitação de Dívidas',
    pageBgDark:
      'radial-gradient(ellipse 85% 65% at 52% 18%, rgba(190,18,60,0.48) 0%, rgba(136,19,55,0.24) 45%, rgba(19,5,10,0.96) 85%), linear-gradient(160deg, #16060c 0%, #2c0a17 50%, #0e0408 100%)',
    pageBgLight:
      'radial-gradient(ellipse 85% 65% at 50% 0%, rgba(244,63,94,0.18) 0%, rgba(255,228,230,0.50) 50%, #fff1f2 100%)',
    sidebarBgDark: '#0e0609',
    themeColorDark: '#16060c',
    themeColorLight: '#ffe4e6',
    glassBgDark: 'rgba(24, 7, 14, 0.58)',
    glassBorderDark: 'rgba(251, 113, 133, 0.26)',
    heroCardClass:
      'border-rose-200/80 bg-white/75 dark:border-rose-400/25 dark:bg-[#240a14]/60',
    heroIconClass:
      'bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-lg shadow-rose-500/45',
    ctaClass:
      'bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 shadow-rose-600/35',
    navActiveClass:
      'bg-rose-500/15 font-semibold text-rose-700 ring-1 ring-rose-500/35 dark:bg-rose-500/20 dark:text-rose-200',
    navIconActiveClass:
      'bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-sm shadow-rose-500/45',
    navIconIdleClass: 'bg-rose-500/12 text-rose-500 dark:bg-rose-500/15 dark:text-rose-400',
  },
  goals: {
    title: 'Metas & Reserva de Emergência',
    pageBgDark:
      'radial-gradient(ellipse 85% 65% at 52% 18%, rgba(13,148,136,0.46) 0%, rgba(15,118,110,0.22) 45%, rgba(4,18,20,0.96) 85%), linear-gradient(160deg, #041416 0%, #07282c 50%, #030e10 100%)',
    pageBgLight:
      'radial-gradient(ellipse 85% 65% at 50% 0%, rgba(20,184,166,0.20) 0%, rgba(204,251,241,0.45) 50%, #f0fdfa 100%)',
    sidebarBgDark: '#050e10',
    themeColorDark: '#041416',
    themeColorLight: '#ccfbf1',
    glassBgDark: 'rgba(6, 22, 25, 0.56)',
    glassBorderDark: 'rgba(45, 212, 191, 0.24)',
    heroCardClass:
      'border-teal-200/80 bg-white/75 dark:border-teal-400/25 dark:bg-[#072124]/60',
    heroIconClass:
      'bg-gradient-to-br from-teal-400 to-cyan-600 text-white shadow-lg shadow-teal-500/40',
    ctaClass:
      'bg-gradient-to-r from-teal-500 to-cyan-600 hover:from-teal-400 hover:to-cyan-500 shadow-teal-500/35',
    navActiveClass:
      'bg-teal-500/15 font-semibold text-teal-700 ring-1 ring-teal-500/35 dark:bg-teal-500/18 dark:text-teal-200',
    navIconActiveClass:
      'bg-gradient-to-br from-teal-400 to-cyan-600 text-white shadow-sm shadow-teal-500/45',
    navIconIdleClass: 'bg-teal-500/12 text-teal-500 dark:bg-teal-500/15 dark:text-teal-400',
  },
  apps: {
    title: 'Apps & Atualização',
    pageBgDark:
      'radial-gradient(ellipse 85% 65% at 52% 18%, rgba(6,182,212,0.44) 0%, rgba(14,116,144,0.22) 45%, rgba(4,16,22,0.96) 85%), linear-gradient(160deg, #04131a 0%, #072633 50%, #030c12 100%)',
    pageBgLight:
      'radial-gradient(ellipse 85% 65% at 50% 0%, rgba(6,182,212,0.20) 0%, rgba(207,250,254,0.50) 50%, #ecfeff 100%)',
    sidebarBgDark: '#050e14',
    themeColorDark: '#04131a',
    themeColorLight: '#cffafe',
    glassBgDark: 'rgba(6, 20, 29, 0.56)',
    glassBorderDark: 'rgba(34, 211, 238, 0.24)',
    heroCardClass:
      'border-cyan-200/80 bg-white/75 dark:border-cyan-400/25 dark:bg-[#07202c]/60',
    heroIconClass:
      'bg-gradient-to-br from-cyan-400 to-sky-600 text-white shadow-lg shadow-cyan-500/45',
    ctaClass:
      'bg-gradient-to-r from-cyan-500 to-sky-600 hover:from-cyan-400 hover:to-sky-500 shadow-cyan-500/35',
    navActiveClass:
      'bg-cyan-500/15 font-semibold text-cyan-700 ring-1 ring-cyan-500/35 dark:bg-cyan-500/18 dark:text-cyan-200',
    navIconActiveClass:
      'bg-gradient-to-br from-cyan-400 to-sky-600 text-white shadow-sm shadow-cyan-500/45',
    navIconIdleClass: 'bg-cyan-500/12 text-cyan-500 dark:bg-cyan-500/15 dark:text-cyan-400',
  },
  settings: {
    title: 'Configurações & Dados',
    pageBgDark:
      'radial-gradient(ellipse 85% 65% at 52% 18%, rgba(99,102,241,0.44) 0%, rgba(67,56,202,0.22) 45%, rgba(9,11,26,0.96) 85%), linear-gradient(160deg, #090b1d 0%, #131838 50%, #060814 100%)',
    pageBgLight:
      'radial-gradient(ellipse 85% 65% at 50% 0%, rgba(99,102,241,0.18) 0%, rgba(224,231,255,0.50) 50%, #eef2ff 100%)',
    sidebarBgDark: '#080a17',
    themeColorDark: '#090b1d',
    themeColorLight: '#e0e7ff',
    glassBgDark: 'rgba(13, 16, 38, 0.58)',
    glassBorderDark: 'rgba(129, 140, 248, 0.25)',
    heroCardClass:
      'border-indigo-200/80 bg-white/75 dark:border-indigo-400/25 dark:bg-[#111633]/60',
    heroIconClass:
      'bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/45',
    ctaClass:
      'bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 shadow-indigo-600/35',
    navActiveClass:
      'bg-indigo-500/15 font-semibold text-indigo-700 ring-1 ring-indigo-500/35 dark:bg-indigo-500/20 dark:text-indigo-200',
    navIconActiveClass:
      'bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm shadow-indigo-500/45',
    navIconIdleClass: 'bg-indigo-500/12 text-indigo-500 dark:bg-indigo-500/15 dark:text-indigo-400',
  },
}
