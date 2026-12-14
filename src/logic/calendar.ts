// Calendário de vencimentos (mesmo arquivo na web e no APK).
import type { Transaction } from '../types/finance'

export interface CalendarDay {
  /** YYYY-MM-DD */
  date: string
  day: number
  items: Transaction[]
  pendingExpense: number
  income: number
  hasOverdue: boolean
  allPaid: boolean
}

/**
 * Grade do mês (semanas começando no domingo). Cada posição é um dia do mês ou null
 * (espaço antes do dia 1 / depois do último). Usa a data de vencimento real (t.date).
 */
export function buildMonthCalendar(transactions: Transaction[], monthKey: string, today: string): Array<CalendarDay | null> {
  const [y, m] = monthKey.split('-').map(Number)
  const daysInMonth = new Date(y, m, 0).getDate()
  const firstWeekday = new Date(y, m - 1, 1).getDay()
  const byDate = new Map<string, Transaction[]>()
  for (const t of transactions) {
    if (!t.date.startsWith(monthKey)) continue
    const list = byDate.get(t.date)
    if (list) list.push(t)
    else byDate.set(t.date, [t])
  }
  const cells: Array<CalendarDay | null> = []
  for (let i = 0; i < firstWeekday; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) {
    const date = `${monthKey}-${String(d).padStart(2, '0')}`
    const items = (byDate.get(date) ?? []).sort((a, b) =>
      a.type === b.type ? b.amount - a.amount : a.type === 'expense' ? -1 : 1,
    )
    const pending = items.filter((t) => t.type === 'expense' && t.status !== 'paid')
    cells.push({
      date,
      day: d,
      items,
      pendingExpense: Math.round(pending.reduce((s, t) => s + t.amount - (t.paidAmount ?? 0), 0) * 100) / 100,
      income: Math.round(items.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0) * 100) / 100,
      hasOverdue: pending.length > 0 && date < today,
      allPaid: items.length > 0 && items.every((t) => t.status === 'paid'),
    })
  }
  while (cells.length % 7 !== 0) cells.push(null)
  return cells
}

export const WEEKDAYS_SHORT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
