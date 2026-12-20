export function SwrLogo() {
  return (
    <div className="flex items-center gap-2.5">
      <img
        src="./favicon.svg"
        alt="SWR Finanças"
        className="h-10 w-10 shrink-0 rounded-xl shadow-sm ring-1 ring-white/15"
      />
      <div className="leading-tight">
        <div className="flex items-baseline gap-1">
          <span className="text-base font-black tracking-tight text-amber-500 dark:text-amber-400">
            SWR
          </span>
          <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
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
