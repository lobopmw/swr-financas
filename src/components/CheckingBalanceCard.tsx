import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Landmark, TrendingDown, TrendingUp } from 'lucide-react'
import { formatCurrency, formatMonthLabel } from '../utils/format'
import { describeBankFreshness } from '../logic/bankFreshness'
import {
  projectMonthEnd,
  type BankBalanceSnapshot,
  type ProjectableTransaction,
} from '../logic/projectedBalance'

interface CheckingBalanceCardProps {
  snapshot: BankBalanceSnapshot | null
  /** Lançamentos já sem as transferências reconhecidas. */
  transactions: ProjectableTransaction[]
}

function currentMonthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Card de destaque do Painel: saldo da conta corrente no banco e projeção do fim do mês. */
export function CheckingBalanceCard({ snapshot, transactions }: CheckingBalanceCardProps) {
  // Atualiza o "há X min" sozinho.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const monthKey = currentMonthKey(new Date(now))
  const projection = useMemo(
    () => (snapshot ? projectMonthEnd(snapshot.total, transactions, monthKey) : null),
    [snapshot, transactions, monthKey],
  )

  if (!snapshot || !projection) return null

  const negativeNow = snapshot.total < 0
  const negativeEnd = projection.projected < 0
  const monthName = formatMonthLabel(monthKey).split(' ')[0].toLowerCase()
  const accountLabel =
    snapshot.accounts.length === 1
      ? snapshot.accounts[0].name
      : `${snapshot.accounts.length} contas correntes`

  return (
    <section className="@container flex flex-col overflow-hidden rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-emerald-50 via-white to-sky-50 p-5 shadow-sm sm:p-6 dark:border-emerald-400/25 dark:from-emerald-950/50 dark:via-[#0d1424] dark:to-sky-950/40">
      <div className="flex flex-1 flex-col justify-between gap-4 @4xl:flex-row @4xl:items-start">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-sm shadow-emerald-500/30">
              <Landmark className="h-4 w-4" />
            </span>
            Saldo na conta corrente
          </div>
          <p
            className={`mt-3 text-4xl font-black tracking-tight sm:text-5xl ${
              negativeNow ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
            }`}
          >
            {formatCurrency(snapshot.total)}
          </p>
          <p className="mt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            {accountLabel} · {describeBankFreshness(snapshot, now)}
          </p>
          {snapshot.accounts.length > 1 && (
            <ul className="mt-2 space-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              {snapshot.accounts.map((a) => (
                <li key={a.id || a.name}>
                  {a.name}
                  {a.number ? ` (${a.number})` : ''}: {formatCurrency(a.balance)}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div
          className={`rounded-2xl border px-4 py-3 @4xl:min-w-[280px] ${
            negativeEnd
              ? 'border-rose-400/50 bg-rose-50 dark:border-rose-500/40 dark:bg-rose-950/40'
              : 'border-slate-200 bg-white/70 dark:border-slate-700/70 dark:bg-slate-900/40'
          }`}
        >
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Saldo projetado no fim de {monthName}
          </p>
          <p
            className={`mt-1 text-2xl font-bold tracking-tight ${
              negativeEnd ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {formatCurrency(projection.projected)}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />+{formatCurrency(projection.receivable)} a
              receber ({projection.receivableCount})
            </span>
            <span className="inline-flex items-center gap-1">
              <TrendingDown className="h-3.5 w-3.5 text-rose-500" />−{formatCurrency(projection.payable)} a
              pagar ({projection.payableCount})
            </span>
          </div>
          {negativeEnd && (
            <p className="mt-2 flex items-start gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Pelo previsto, a conta fica negativa até o fim do mês. Reveja as contas ou os ganhos.
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
