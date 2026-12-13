import { ArrowDownRight, ArrowUpRight, Clock, Scale } from 'lucide-react'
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
    totalIncome > 0 ? Math.round((totalExpense / totalIncome) * 100) : 0
  const isOverBudget = totalIncome > 0 && totalExpense > totalIncome

  return (
    <section className="kpi-strip grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {/* 1. Ganhos */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300 dark:border-slate-800/80 dark:bg-[#0d1424] dark:hover:border-slate-700/80">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Ganhos do mês
          </span>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-sm shadow-emerald-500/25">
            <ArrowUpRight className="h-4.5 w-4.5" />
          </span>
        </div>
        <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {formatCurrency(totalIncome)}
        </p>
        <p className="mt-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
          Salário e projetos do mês
        </p>
      </div>

      {/* 2. Gastos */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300 dark:border-slate-800/80 dark:bg-[#0d1424] dark:hover:border-slate-700/80">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Gastos do mês
          </span>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500 text-white shadow-sm shadow-blue-500/25">
            <ArrowDownRight className="h-4.5 w-4.5" />
          </span>
        </div>
        <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {formatCurrency(totalExpense)}
        </p>
        <p className="mt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
          Já pago: <span className="text-emerald-600 dark:text-emerald-400">{formatCurrency(paidExpense)}</span>
        </p>
      </div>

      {/* 3. Saldo previsto */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300 dark:border-slate-800/80 dark:bg-[#0d1424] dark:hover:border-slate-700/80">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Saldo previsto
          </span>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-500 text-white shadow-sm shadow-violet-500/25">
            <Scale className="h-4.5 w-4.5" />
          </span>
        </div>
        <p
          className={`mt-3 text-2xl font-bold tracking-tight ${
            balance >= 0
              ? 'text-slate-900 dark:text-white'
              : 'text-rose-600 dark:text-rose-400'
          }`}
        >
          {formatCurrency(balance)}
        </p>
        <p
          className={`mt-1.5 text-xs font-medium ${
            isOverBudget
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-violet-600 dark:text-violet-400'
          }`}
        >
          {totalIncome > 0
            ? `${spentPercent}% da renda comprometida`
            : 'Lance seus ganhos do mês'}
        </p>
      </div>

      {/* 4. Contas pendentes */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300 dark:border-slate-800/80 dark:bg-[#0d1424] dark:hover:border-slate-700/80">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            A pagar no mês
          </span>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm shadow-amber-500/25">
            <Clock className="h-4.5 w-4.5" />
          </span>
        </div>
        <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {formatCurrency(pendingExpense)}
        </p>
        <p className="mt-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
          {pendingCount === 0
            ? 'Todas as contas quitadas'
            : `${pendingCount} ${pendingCount === 1 ? 'conta aguardando' : 'contas aguardando'}`}
        </p>
      </div>
    </section>
  )
}
