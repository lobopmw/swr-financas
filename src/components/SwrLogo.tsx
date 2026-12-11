export function SwrLogo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 via-teal-600 to-blue-900 shadow-sm ring-1 ring-white/15">
        <svg viewBox="0 0 40 40" className="h-7 w-7" fill="none" aria-hidden="true">
          <path
            d="M8 27L16 19L21 24L31 12"
            stroke="#5eead4"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M25 12H31V18"
            stroke="#5eead4"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="8" cy="27" r="2.3" fill="#ffffff" />
          <circle cx="16" cy="19" r="2.3" fill="#ffffff" />
          <circle cx="21" cy="24" r="2.3" fill="#ffffff" />
        </svg>
      </div>
      <div className="leading-tight">
        <div className="flex items-baseline gap-1">
          <span className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
            SWR
          </span>
          <span className="text-base font-semibold tracking-tight text-teal-600 dark:text-teal-400">
            Finanças
          </span>
        </div>
        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          Gestão Familiar Mensal
        </p>
      </div>
    </div>
  )
}
