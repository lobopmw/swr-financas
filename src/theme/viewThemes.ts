export type ActiveViewId =
  | 'dashboard'
  | 'card_statement'
  | 'budgets'
  | 'calendar'
  | 'hidden_expenses'
  | 'debts'
  | 'goals'

export interface ViewTheme {
  title: string
  /** Gradiente radial de fundo no modo escuro (estilo aura ambiente). */
  ambientDark: string
  /** Gradiente radial suave de fundo no modo claro. */
  ambientLight: string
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
    ambientDark:
      'radial-gradient(ellipse 80% 52% at 50% -5%, rgba(59,130,246,0.28) 0%, rgba(37,99,235,0.10) 42%, transparent 75%)',
    ambientLight:
      'radial-gradient(ellipse 80% 50% at 50% -5%, rgba(59,130,246,0.13) 0%, transparent 70%)',
    heroCardClass:
      'border-blue-200/80 bg-gradient-to-r from-white via-blue-50/40 to-blue-100/50 dark:border-blue-500/25 dark:from-[#0f1a33]/90 dark:via-[#0d162b]/90 dark:to-[#102042]/90',
    heroIconClass:
      'bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-lg shadow-blue-500/35',
    ctaClass:
      'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-blue-600/30',
    navActiveClass:
      'bg-blue-500/12 font-semibold text-blue-700 ring-1 ring-blue-500/30 dark:bg-blue-500/15 dark:text-blue-200',
    navIconActiveClass:
      'bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-sm shadow-blue-500/40',
    navIconIdleClass: 'bg-blue-500/12 text-blue-500 dark:bg-blue-500/15 dark:text-blue-400',
  },
  card_statement: {
    title: 'Fatura do Cartão',
    ambientDark:
      'radial-gradient(ellipse 80% 52% at 50% -5%, rgba(14,165,233,0.28) 0%, rgba(2,132,199,0.10) 42%, transparent 75%)',
    ambientLight:
      'radial-gradient(ellipse 80% 50% at 50% -5%, rgba(14,165,233,0.14) 0%, transparent 70%)',
    heroCardClass:
      'border-sky-200/80 bg-gradient-to-r from-white via-sky-50/40 to-cyan-100/50 dark:border-sky-500/25 dark:from-[#0b1b30]/90 dark:via-[#0c1829]/90 dark:to-[#0d253d]/90',
    heroIconClass:
      'bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-lg shadow-sky-500/35',
    ctaClass:
      'bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 shadow-sky-500/30',
    navActiveClass:
      'bg-sky-500/12 font-semibold text-sky-700 ring-1 ring-sky-500/30 dark:bg-sky-500/15 dark:text-sky-200',
    navIconActiveClass:
      'bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-sm shadow-sky-500/40',
    navIconIdleClass: 'bg-sky-500/12 text-sky-500 dark:bg-sky-500/15 dark:text-sky-400',
  },
  budgets: {
    title: 'Orçamentos',
    ambientDark:
      'radial-gradient(ellipse 80% 52% at 50% -5%, rgba(16,185,129,0.26) 0%, rgba(5,150,105,0.10) 42%, transparent 75%)',
    ambientLight:
      'radial-gradient(ellipse 80% 50% at 50% -5%, rgba(16,185,129,0.13) 0%, transparent 70%)',
    heroCardClass:
      'border-emerald-200/80 bg-gradient-to-r from-white via-emerald-50/40 to-teal-100/45 dark:border-emerald-500/25 dark:from-[#0a1e1c]/90 dark:via-[#0c1a1c]/90 dark:to-[#0d2622]/90',
    heroIconClass:
      'bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-lg shadow-emerald-500/35',
    ctaClass:
      'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-emerald-600/30',
    navActiveClass:
      'bg-emerald-500/12 font-semibold text-emerald-700 ring-1 ring-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200',
    navIconActiveClass:
      'bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-sm shadow-emerald-500/40',
    navIconIdleClass: 'bg-emerald-500/12 text-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-400',
  },
  calendar: {
    title: 'Calendário de vencimentos',
    ambientDark:
      'radial-gradient(ellipse 80% 52% at 50% -5%, rgba(245,158,11,0.24) 0%, rgba(217,119,6,0.09) 42%, transparent 75%)',
    ambientLight:
      'radial-gradient(ellipse 80% 50% at 50% -5%, rgba(245,158,11,0.13) 0%, transparent 70%)',
    heroCardClass:
      'border-amber-200/80 bg-gradient-to-r from-white via-amber-50/40 to-orange-100/45 dark:border-amber-500/25 dark:from-[#1f190e]/90 dark:via-[#1a1612]/90 dark:to-[#291e10]/90',
    heroIconClass:
      'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg shadow-amber-500/35',
    ctaClass:
      'bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 shadow-amber-500/30',
    navActiveClass:
      'bg-amber-500/12 font-semibold text-amber-700 ring-1 ring-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200',
    navIconActiveClass:
      'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm shadow-amber-500/40',
    navIconIdleClass: 'bg-amber-500/12 text-amber-500 dark:bg-amber-500/15 dark:text-amber-400',
  },
  hidden_expenses: {
    title: 'Gastos Ocultos',
    ambientDark:
      'radial-gradient(ellipse 80% 52% at 50% -5%, rgba(168,85,247,0.30) 0%, rgba(124,58,237,0.12) 42%, transparent 75%)',
    ambientLight:
      'radial-gradient(ellipse 80% 50% at 50% -5%, rgba(168,85,247,0.14) 0%, transparent 70%)',
    heroCardClass:
      'border-purple-200/80 bg-gradient-to-r from-white via-purple-50/40 to-fuchsia-100/45 dark:border-purple-500/30 dark:from-[#1b1030]/90 dark:via-[#160f29]/90 dark:to-[#25123d]/90',
    heroIconClass:
      'bg-gradient-to-br from-purple-500 to-fuchsia-600 text-white shadow-lg shadow-purple-500/40',
    ctaClass:
      'bg-gradient-to-r from-purple-600 to-fuchsia-600 hover:from-purple-500 hover:to-fuchsia-500 shadow-purple-600/30',
    navActiveClass:
      'bg-purple-500/15 font-semibold text-purple-700 ring-1 ring-purple-500/35 dark:bg-purple-500/20 dark:text-purple-200',
    navIconActiveClass:
      'bg-gradient-to-br from-purple-500 to-fuchsia-600 text-white shadow-sm shadow-purple-500/45',
    navIconIdleClass: 'bg-purple-500/12 text-purple-500 dark:bg-purple-500/15 dark:text-purple-400',
  },
  debts: {
    title: 'Quitação de Dívidas',
    ambientDark:
      'radial-gradient(ellipse 80% 52% at 50% -5%, rgba(244,63,94,0.28) 0%, rgba(225,29,72,0.10) 42%, transparent 75%)',
    ambientLight:
      'radial-gradient(ellipse 80% 50% at 50% -5%, rgba(244,63,94,0.13) 0%, transparent 70%)',
    heroCardClass:
      'border-rose-200/80 bg-gradient-to-r from-white via-rose-50/40 to-pink-100/45 dark:border-rose-500/30 dark:from-[#26101b]/90 dark:via-[#1e1019]/90 dark:to-[#301222]/90',
    heroIconClass:
      'bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-lg shadow-rose-500/40',
    ctaClass:
      'bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 shadow-rose-600/30',
    navActiveClass:
      'bg-rose-500/12 font-semibold text-rose-700 ring-1 ring-rose-500/30 dark:bg-rose-500/18 dark:text-rose-200',
    navIconActiveClass:
      'bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-sm shadow-rose-500/45',
    navIconIdleClass: 'bg-rose-500/12 text-rose-500 dark:bg-rose-500/15 dark:text-rose-400',
  },
  goals: {
    title: 'Metas & Reserva de Emergência',
    ambientDark:
      'radial-gradient(ellipse 80% 52% at 50% -5%, rgba(20,184,166,0.28) 0%, rgba(13,148,136,0.10) 42%, transparent 75%)',
    ambientLight:
      'radial-gradient(ellipse 80% 50% at 50% -5%, rgba(20,184,166,0.13) 0%, transparent 70%)',
    heroCardClass:
      'border-teal-200/80 bg-gradient-to-r from-white via-teal-50/40 to-cyan-100/45 dark:border-teal-500/30 dark:from-[#0b2024]/90 dark:via-[#0c1a20]/90 dark:to-[#0d2a2e]/90',
    heroIconClass:
      'bg-gradient-to-br from-teal-400 to-cyan-600 text-white shadow-lg shadow-teal-500/35',
    ctaClass:
      'bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-500 hover:to-cyan-500 shadow-teal-600/30',
    navActiveClass:
      'bg-teal-500/12 font-semibold text-teal-700 ring-1 ring-teal-500/30 dark:bg-teal-500/18 dark:text-teal-200',
    navIconActiveClass:
      'bg-gradient-to-br from-teal-400 to-cyan-600 text-white shadow-sm shadow-teal-500/45',
    navIconIdleClass: 'bg-teal-500/12 text-teal-500 dark:bg-teal-500/15 dark:text-teal-400',
  },
}
