import { Landmark } from 'lucide-react'
import { useMemo } from 'react'
import { getUnconfirmedPlanned } from '../logic/matchPlanned'
import type { Transaction } from '../types/finance'
import { formatCurrency, formatShortDate, getRemainingAmount, getTodayDateInput } from '../utils/format'

const CARD = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-[#0d1424]'

/**
 * Previstos do mês ("a pagar"/"a receber") que o banco ainda não confirmou e
 * já deveriam ter caído (vencidos ou em até 3 dias). Some quando não há nenhum.
 */
export function UnconfirmedPlannedCard({
  monthTransactions,
  onPay,
  maxItems = 6,
}: {
  monthTransactions: Transaction[]
  onPay: (tx: Transaction) => void
  maxItems?: number
}) {
  const today = getTodayDateInput()
  const list = useMemo(() => getUnconfirmedPlanned(monthTransactions, today), [monthTransactions, today])
  if (list.length === 0) return null

  const pendingIn = list.filter((t) => t.type === 'income').reduce((s, t) => s + getRemainingAmount(t), 0)
  const pendingOut = list.filter((t) => t.type === 'expense').reduce((s, t) => s + getRemainingAmount(t), 0)

  return (
    <div className={CARD}>
      <h2 className="mb-1 flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
        <Landmark className="h-4 w-4 text-amber-500" /> Previstos que o banco ainda não confirmou
      </h2>
      <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
        Vencidos ou chegando em até 3 dias. Ao sincronizar o banco, os que baterem viram pagos sozinhos.
        {pendingIn > 0 && <> A receber: <strong className="text-emerald-600 dark:text-emerald-400">{formatCurrency(pendingIn)}</strong>.</>}
        {pendingOut > 0 && <> A pagar: <strong className="text-rose-600 dark:text-rose-400">{formatCurrency(pendingOut)}</strong>.</>}
      </p>
      <ul className="space-y-1.5">
        {list.slice(0, maxItems).map((t) => (
          <li key={t.id} className="flex items-center gap-2 text-sm">
            <span className={`w-12 shrink-0 text-xs font-semibold ${t.date < today ? 'text-rose-500' : 'text-slate-500 dark:text-slate-400'}`}>
              {formatShortDate(t.date)}
            </span>
            <span className="min-w-0 flex-1 truncate text-slate-700 dark:text-slate-200">{t.description}</span>
            <span className={`shrink-0 text-xs font-semibold ${t.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              {t.type === 'income' ? '+' : '-'} {formatCurrency(getRemainingAmount(t))}
            </span>
            <button
              type="button"
              onClick={() => onPay(t)}
              className="shrink-0 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {t.type === 'income' ? 'Recebi' : 'Paguei'}
            </button>
          </li>
        ))}
      </ul>
      {list.length > maxItems && (
        <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">e mais {list.length - maxItems}.</p>
      )}
    </div>
  )
}
