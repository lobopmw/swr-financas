import { ArrowDownCircle, ArrowUpCircle, Clock, Scale } from 'lucide-react'
import { formatCurrency } from '../utils/format'

interface SummaryCardsProps {
  totalIncome: number
  totalExpense: number
  paidExpense: number
  pendingExpense: number
  pendingCount: number
}

export function SummaryCards({
  totalIncome,
  totalExpense,
  paidExpense,
  pendingExpense,
  pendingCount,
}: SummaryCardsProps) {
  const balance = totalIncome - totalExpense
  const spentPercent =
    totalIncome > 0 ? Math.min(Math.round((totalExpense / totalIncome) * 100), 100) : 0
  const isOverBudget = totalIncome > 0 && totalExpense > totalIncome

  return (
    <section className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <span>Ganhos do mês</span>
            <ArrowUpCircle className="h-5 w-5 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400">
            {formatCurrency(totalIncome)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Salário e projetos do mês
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <span>Gastos do mês</span>
            <ArrowDownCircle className="h-5 w-5 text-rose-500" />
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-rose-600 dark:text-rose-400">
            {formatCurrency(totalExpense)}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs">
            <span className="text-emerald-600 dark:text-emerald-400">
              Pago: {formatCurrency(paidExpense)}
            </span>
            {pendingCount > 0 && (
              <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                <Clock className="h-3 w-3" />
                Falta {formatCurrency(pendingExpense)}
              </span>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <span>Saldo previsto</span>
            <Scale className={`h-5 w-5 ${balance >= 0 ? 'text-teal-500' : 'text-rose-500'}`} />
          </div>
          <p
            className={`mt-2 text-2xl font-bold tracking-tight ${
              balance >= 0
                ? 'text-slate-900 dark:text-white'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatCurrency(balance)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {totalIncome > 0
              ? isOverBudget
                ? 'Gastos acima dos ganhos do mês'
                : `${spentPercent}% dos ganhos comprometidos`
              : 'Lance seus ganhos para acompanhar o saldo'}
          </p>
        </div>
      </div>

      {totalIncome > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
            <span>Comprometimento da renda mensal</span>
            <span
              className={
                isOverBudget
                  ? 'font-semibold text-rose-600 dark:text-rose-400'
                  : 'font-semibold text-slate-800 dark:text-white'
              }
            >
              {Math.round((totalExpense / totalIncome) * 100)}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isOverBudget
                  ? 'bg-rose-500'
                  : spentPercent >= 85
                    ? 'bg-amber-500'
                    : 'bg-teal-500'
              }`}
              style={{ width: `${spentPercent}%` }}
            />
          </div>
        </div>
      )}
    </section>
  )
}
