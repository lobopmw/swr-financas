import { CalendarDays, CheckCircle2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Category, Transaction } from '../types/finance'
import { formatCurrency, formatDayWithWeekday, getDueInfo, getRemainingAmount, getTodayDateInput } from '../utils/format'
import { buildMonthCalendar, WEEKDAYS_SHORT } from '../logic/calendar'

const CARD = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-[#0d1424]'

/** Calendário de vencimentos do mês: grade + contas do dia escolhido. */
export function CalendarView({
  transactions,
  categories,
  monthKey,
  onPay,
}: {
  transactions: Transaction[]
  categories: Category[]
  monthKey: string
  onPay: (t: Transaction) => void
}) {
  const today = getTodayDateInput()
  const cells = useMemo(() => buildMonthCalendar(transactions, monthKey, today), [transactions, monthKey, today])
  const firstWithBills = cells.find((c) => c && c.date >= today && c.pendingExpense > 0)?.date
  const [picked, setPicked] = useState<string | null>(null)
  const todayHasItems = cells.some((c) => c?.date === today && c.items.length > 0)
  const selectedDate =
    picked && picked.startsWith(monthKey)
      ? picked
      : todayHasItems
        ? today
        : (firstWithBills ?? (today.startsWith(monthKey) ? today : `${monthKey}-01`))
  const selected = cells.find((c) => c?.date === selectedDate) ?? null
  const catMap = new Map(categories.map((c) => [c.id, c]))

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      <div className={`${CARD} lg:col-span-7`}>
        <h2 className="mb-1 flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
          <CalendarDays className="h-4 w-4 text-blue-500" /> Calendário de vencimentos
        </h2>
        <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
          Vermelho = atrasada · amarelo = a pagar · verde = tudo pago no dia. Clique num dia para ver as contas.
        </p>
        <div className="grid grid-cols-7 gap-1.5 text-center">
          {WEEKDAYS_SHORT.map((w, i) => (
            <div key={i} className="pb-1 text-[11px] font-bold text-slate-400">
              {w}
            </div>
          ))}
          {cells.map((c, i) => {
            if (!c) return <div key={i} />
            const isSel = c.date === selectedDate
            const isToday = c.date === today
            const tone = c.hasOverdue
              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
              : c.pendingExpense > 0
                ? 'bg-amber-400/15 text-amber-800 dark:text-amber-200'
                : c.allPaid
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : 'text-slate-600 dark:text-slate-300'
            return (
              <button
                key={c.date}
                type="button"
                onClick={() => setPicked(c.date)}
                className={`flex min-h-[58px] flex-col items-center justify-start rounded-xl px-0.5 py-1.5 text-sm transition ${tone} ${
                  isSel ? 'ring-2 ring-blue-500' : 'hover:ring-1 hover:ring-slate-300 dark:hover:ring-slate-700'
                }`}
                aria-label={`Dia ${c.day}${c.items.length ? `, ${c.items.length} lançamento(s)` : ''}`}
              >
                <span className={`font-bold ${isToday ? 'rounded-full bg-blue-600 px-1.5 text-white' : ''}`}>{c.day}</span>
                {c.pendingExpense > 0 ? (
                  <span className="mt-0.5 text-[10px] font-semibold leading-tight">
                    {formatCurrency(c.pendingExpense).replace('R$', '').trim()}
                  </span>
                ) : c.items.length > 0 ? (
                  <span className="mt-1 h-1.5 w-1.5 rounded-full bg-current" />
                ) : null}
              </button>
            )
          })}
        </div>
      </div>

      <div className={`${CARD} lg:col-span-5`}>
        <h3 className="mb-3 text-sm font-semibold capitalize text-slate-900 dark:text-white">
          {selected ? formatDayWithWeekday(selected.date) : 'Escolha um dia'}
        </h3>
        {!selected || selected.items.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">Nada vence neste dia.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {selected.items.map((t) => {
              const due = getDueInfo(t)
              const paid = t.status === 'paid'
              return (
                <li key={t.id} className="flex items-center gap-3 py-2.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: catMap.get(t.categoryId)?.color ?? '#64748b' }} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">{t.description}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {catMap.get(t.categoryId)?.name ?? 'Outros'} · {due.label}
                    </p>
                  </div>
                  <span className={`text-sm font-semibold ${t.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-white'}`}>
                    {t.type === 'income' ? '+' : '−'} {formatCurrency(paid ? t.amount : getRemainingAmount(t))}
                  </span>
                  {paid ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" aria-label="Pago" />
                  ) : (
                    <button
                      type="button"
                      onClick={() => onPay(t)}
                      className="shrink-0 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-blue-500"
                    >
                      {t.type === 'income' ? 'Receber' : 'Pagar'}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
