import { BellRing, CalendarDays, Check, CheckCircle2, Send, StickyNote } from 'lucide-react'
import { useMemo, useState } from 'react'
import { fromCents } from '../logic/hiddenExpenses'
import type { Category, FinanceNote, Transaction } from '../types/finance'
import { formatCurrency, formatDayWithWeekday, getDueInfo, getRemainingAmount, getTodayDateInput } from '../utils/format'
import { buildMonthCalendar, WEEKDAYS_SHORT } from '../logic/calendar'

const CARD = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-[#0d1424]'

/** Calendário de vencimentos do mês: grade + contas do dia escolhido. */
export function CalendarView({
  transactions,
  categories,
  monthKey,
  notes = [],
  onPay,
  onLaunchNote,
  onToggleNoteDone,
}: {
  transactions: Transaction[]
  categories: Category[]
  monthKey: string
  notes?: FinanceNote[]
  onPay: (t: Transaction) => void
  onLaunchNote?: (n: FinanceNote) => void
  onToggleNoteDone?: (id: string) => void
}) {
  const today = getTodayDateInput()
  const cells = useMemo(() => buildMonthCalendar(transactions, monthKey, today), [transactions, monthKey, today])
  const notesByDate = useMemo(() => {
    const map = new Map<string, FinanceNote[]>()
    for (const n of notes) {
      if (n.done || !n.dueDate || !n.dueDate.startsWith(monthKey)) continue
      const list = map.get(n.dueDate) ?? []
      list.push(n)
      map.set(n.dueDate, list)
    }
    return map
  }, [notes, monthKey])
  const firstWithBills = cells.find((c) => c && c.date >= today && c.pendingExpense > 0)?.date
  const [picked, setPicked] = useState<string | null>(null)
  const todayHasItems =
    cells.some((c) => c?.date === today && c.items.length > 0) || notesByDate.has(today)
  const selectedDate =
    picked && picked.startsWith(monthKey)
      ? picked
      : todayHasItems
        ? today
        : (firstWithBills ?? (today.startsWith(monthKey) ? today : `${monthKey}-01`))
  const selected = cells.find((c) => c?.date === selectedDate) ?? null
  const selectedNotes = selected ? (notesByDate.get(selected.date) ?? []) : []
  const catMap = new Map(categories.map((c) => [c.id, c]))

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      <div className={`${CARD} lg:col-span-7`}>
        <h2 className="mb-1 flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
          <CalendarDays className="h-4 w-4 text-blue-500" /> Calendário de vencimentos
        </h2>
        <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
          Vermelho = atrasada · amarelo = a pagar · verde = tudo pago · ícone laranja = Post-it agendado.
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
            const dayNotes = notesByDate.get(c.date) ?? []
            const tone = c.hasOverdue
              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
              : c.pendingExpense > 0
                ? 'bg-amber-400/15 text-amber-800 dark:text-amber-200'
                : dayNotes.length > 0
                  ? 'bg-orange-500/15 text-orange-700 dark:text-orange-200'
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
                aria-label={`Dia ${c.day}${c.items.length ? `, ${c.items.length} lançamento(s)` : ''}${dayNotes.length ? `, ${dayNotes.length} post-it(s)` : ''}`}
              >
                <span className={`font-bold ${isToday ? 'rounded-full bg-blue-600 px-1.5 text-white' : ''}`}>{c.day}</span>
                {c.pendingExpense > 0 ? (
                  <span className="mt-0.5 text-[10px] font-semibold leading-tight">
                    {formatCurrency(c.pendingExpense).replace('R$', '').trim()}
                  </span>
                ) : c.items.length > 0 ? (
                  <span className="mt-1 h-1.5 w-1.5 rounded-full bg-current" />
                ) : null}
                {dayNotes.length > 0 && (
                  <span className="mt-0.5 inline-flex items-center gap-0.5 rounded-full bg-amber-500/25 px-1 text-[9px] font-bold text-amber-700 dark:text-amber-200">
                    <StickyNote className="h-2.5 w-2.5" />
                    {dayNotes.length}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      <div className={`${CARD} lg:col-span-5`}>
        <h3 className="mb-3 text-sm font-semibold capitalize text-slate-900 dark:text-white">
          {selected ? formatDayWithWeekday(selected.date) : 'Escolha um dia'}
        </h3>
        {!selected || (selected.items.length === 0 && selectedNotes.length === 0) ? (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">Nada vence neste dia.</p>
        ) : (
          <div className="space-y-4">
            {selected.items.length > 0 && (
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

            {selectedNotes.length > 0 && (
              <div className="space-y-2 border-t border-slate-200/70 pt-3 dark:border-slate-800">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-300">
                  <StickyNote className="h-3.5 w-3.5" />
                  Post-its agendados ({selectedNotes.length})
                </p>
                {selectedNotes.map((note) => (
                  <div
                    key={note.id}
                    className="rounded-xl border border-amber-300/50 bg-amber-50/70 p-3 dark:border-amber-500/30 dark:bg-amber-500/10"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-white">{note.title}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                          {note.estimatedCents ? (
                            <strong className="tabular-nums text-slate-900 dark:text-white">
                              {formatCurrency(fromCents(note.estimatedCents))}
                            </strong>
                          ) : null}
                          {note.alertTwoWeeksBefore !== false && (
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                              <BellRing className="h-3 w-3" />
                              Alerta 14d antes
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    {(onLaunchNote || onToggleNoteDone) && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        {onLaunchNote && (
                          <button
                            type="button"
                            onClick={() => onLaunchNote(note)}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-800 dark:bg-white/15 dark:hover:bg-white/25"
                          >
                            <Send className="h-3 w-3" />
                            Lançar no mês
                          </button>
                        )}
                        {onToggleNoteDone && (
                          <button
                            type="button"
                            onClick={() => onToggleNoteDone(note.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300"
                          >
                            <Check className="h-3 w-3" />
                            Concluir
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
