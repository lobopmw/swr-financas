import {
  AlertTriangle,
  ArrowLeftRight,
  CalendarArrowUp,
  CalendarX2,
  CheckCircle2,
  Clock,
  CreditCard,
  Pencil,
  Repeat,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import type { Category, Transaction } from '../types/finance'
import {
  formatCurrency,
  formatDayWithWeekday,
  formatShortDate,
  getDueInfo,
  getRemainingAmount,
  getTransactionMonthKey,
} from '../utils/format'

export type ListFilter = 'all' | 'expense' | 'income' | 'pending'

interface TransactionListProps {
  transactions: Transaction[]
  /** Ids que não somam nos totais (transferência, aplicação, pagamento de fatura). */
  transferIds?: Set<string>
  categories: Category[]
  filter: ListFilter
  onFilterChange: (filter: ListFilter) => void
  selectedCategoryId: string | null
  onClearCategoryFilter: () => void
  onPayClick: (transaction: Transaction) => void
  onDeferToNextMonth: (id: string) => void
  onReopenStatus: (id: string) => void
  onEdit: (transaction: Transaction) => void
  onDelete: (id: string) => void
}

export function TransactionList({
  transactions,
  transferIds,
  categories,
  filter,
  onFilterChange,
  selectedCategoryId,
  onClearCategoryFilter,
  onPayClick,
  onDeferToNextMonth,
  onReopenStatus,
  onEdit,
  onDelete,
}: TransactionListProps) {
  const categoryMap = new Map(categories.map((c) => [c.id, c]))

  const filtered = transactions
    .filter((t) => {
      if (selectedCategoryId && t.categoryId !== selectedCategoryId) return false
      if (filter === 'expense') return t.type === 'expense'
      if (filter === 'income') return t.type === 'income'
      if (filter === 'pending') return t.status === 'pending'
      return true
    })
    .sort((a, b) => {
      // Pendentes primeiro, ordenados por vencimento; depois pagos
      if (a.status !== b.status) return a.status === 'pending' ? -1 : 1
      return a.date.localeCompare(b.date)
    })

  const selectedCategoryName = selectedCategoryId
    ? categoryMap.get(selectedCategoryId)?.name
    : null

  const tabs: { id: ListFilter; label: string }[] = [
    { id: 'all', label: 'Todos' },
    { id: 'expense', label: 'Despesas' },
    { id: 'income', label: 'Ganhos' },
    { id: 'pending', label: 'Pendentes' },
  ]

  return (
    <div className="tx-card rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-[#0d1424]">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Lançamentos do mês
          </h2>
          {selectedCategoryName && (
            <div className="mt-1 flex items-center gap-2 text-xs text-teal-600 dark:text-teal-400">
              <span>
                Filtrando por: <strong>{selectedCategoryName}</strong>
              </span>
              <button
                type="button"
                onClick={onClearCategoryFilter}
                className="underline hover:opacity-80"
              >
                Remover
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onFilterChange(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center dark:border-slate-800">
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            Nenhum lançamento encontrado
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Use o botão &ldquo;Novo lançamento&rdquo; para adicionar ganhos ou despesas do mês.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {filtered.map((item) => {
            const category = categoryMap.get(item.categoryId)
            const isIncome = item.type === 'income'
            const isPaid = item.status === 'paid'
            const due = getDueInfo(item)
            const remaining = getRemainingAmount(item)
            const isPartial = !isPaid && (item.paidAmount ?? 0) > 0
            const isDeferredFromOtherMonth =
              getTransactionMonthKey(item) !== item.date.slice(0, 7)

            const statusBadge = () => {
              if (due.state === 'paid') {
                return (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                )
              }
              if (due.state === 'overdue') {
                return (
                  <span
                    title={due.label}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400"
                  >
                    <CalendarX2 className="h-5 w-5" />
                  </span>
                )
              }
              if (due.state === 'due_today' || due.state === 'due_soon') {
                return (
                  <span
                    title={due.label}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400"
                  >
                    <AlertTriangle className="h-5 w-5" />
                  </span>
                )
              }
              return (
                <span
                  title={due.label}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                >
                  <Clock className="h-5 w-5" />
                </span>
              )
            }

            return (
              <li
                key={item.id}
                className="flex flex-col gap-3 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  {statusBadge()}

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {item.description}
                      </p>
                      {item.isCreditCard && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                          <CreditCard className="h-2.5 w-2.5" />
                          {item.cardBrand ?? 'Cartão'}
                        </span>
                      )}
                      {transferIds?.has(item.id) && (
                        <span
                          title="Transferência, aplicação ou pagamento de fatura: não soma em ganhos e gastos. Edite para mudar."
                          className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-700 dark:bg-sky-500/20 dark:text-sky-300"
                        >
                          <ArrowLeftRight className="h-2.5 w-2.5" />
                          Transferência
                        </span>
                      )}
                      {item.isFixed && (
                        <span
                          title="Lançamento fixo mensal"
                          className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                        >
                          <Repeat className="h-2.5 w-2.5" />
                          Fixo
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                      <span
                        className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium text-white"
                        style={{ backgroundColor: category?.color ?? '#64748b' }}
                      >
                        {category?.name ?? 'Outros'}
                      </span>

                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {isDeferredFromOtherMonth
                          ? `Venc. ${formatShortDate(item.date)}`
                          : formatDayWithWeekday(item.date)}
                      </span>
                      {isDeferredFromOtherMonth && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-300">
                          Adiada
                        </span>
                      )}

                      {!isPaid && (
                        <>
                          <span className="text-slate-400">·</span>
                          <span
                            className={`font-medium ${
                              due.state === 'overdue'
                                ? 'text-rose-600 dark:text-rose-400'
                                : due.state === 'due_today' || due.state === 'due_soon'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {due.label}
                          </span>
                        </>
                      )}
                    </div>

                    {isPartial && (
                      <p className="mt-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                        Pago parcial: {formatCurrency(item.paidAmount ?? 0)} · Restam{' '}
                        {formatCurrency(remaining)}
                      </p>
                    )}

                    {item.rolloverNote && (
                      <p className="mt-1 text-[11px] text-blue-600 dark:text-blue-400">
                        {item.rolloverNote}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-between gap-2 pl-13 sm:justify-end sm:pl-0">
                  <div className="text-left sm:text-right">
                    <span
                      className={`block text-sm font-bold sm:text-base ${
                        isIncome
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {isIncome ? '+' : '-'} {formatCurrency(item.amount)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    {!isPaid ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onPayClick(item)}
                          className="rounded-lg bg-teal-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700"
                        >
                          Efetivar
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeferToNextMonth(item.id)}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-amber-500/15 hover:text-amber-500"
                          title="Adiar para o próximo mês (mantém a data de vencimento original)"
                          aria-label={`Adiar ${item.description} para o próximo mês`}
                        >
                          <CalendarArrowUp className="h-4 w-4" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onReopenStatus(item.id)}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-amber-600 dark:hover:bg-slate-800 dark:hover:text-amber-400"
                        title="Marcar como pendente novamente"
                        aria-label={`Reabrir ${item.description}`}
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onEdit(item)}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      title="Editar"
                      aria-label={`Editar ${item.description}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                      title="Excluir"
                      aria-label={`Excluir ${item.description}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
