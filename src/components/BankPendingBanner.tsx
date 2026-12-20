import { Landmark } from 'lucide-react'
import { formatCurrency } from '../utils/format'

interface BankPendingBannerProps {
  items: { type: 'income' | 'expense'; amount: number; isTransfer?: boolean }[]
  onReview: () => void
  onDismiss: () => void
}

/** Aviso do Painel: a sincronização automática achou lançamentos novos no banco. */
export function BankPendingBanner({ items, onReview, onDismiss }: BankPendingBannerProps) {
  if (items.length === 0) return null
  const counted = items.filter((i) => !i.isTransfer)
  const income = counted.filter((i) => i.type === 'income').reduce((s, i) => s + i.amount, 0)
  const expense = counted.filter((i) => i.type === 'expense').reduce((s, i) => s + i.amount, 0)
  const n = items.length
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-yellow-500/50 bg-yellow-400/10 px-4 py-3 text-sm text-yellow-900 dark:text-yellow-100">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-yellow-400 text-slate-900">
          <Landmark className="h-4 w-4" />
        </span>
        <div>
          <p className="font-semibold">
            {n === 1 ? '1 lançamento novo do BB para revisar' : `${n} lançamentos novos do BB para revisar`}
          </p>
          <p className="text-xs opacity-80">
            {income > 0 && <>Entradas {formatCurrency(income)}</>}
            {income > 0 && expense > 0 && ' · '}
            {expense > 0 && <>Saídas {formatCurrency(expense)}</>}
            {income === 0 && expense === 0 && 'Movimentações entre contas'}
            {' · nada foi importado ainda'}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-lg px-3 py-1.5 text-xs font-semibold opacity-80 hover:bg-yellow-400/20 hover:opacity-100"
        >
          Dispensar
        </button>
        <button
          type="button"
          onClick={onReview}
          className="rounded-lg bg-yellow-400 px-4 py-1.5 text-xs font-bold text-slate-900 hover:bg-yellow-300"
        >
          Revisar
        </button>
      </div>
    </div>
  )
}
