import type { Transaction } from '../types/finance'

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value)
}

export function getCurrentMonthKey(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  return `${year}-${month}`
}

export function getTodayDateInput(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [yearStr, monthStr] = monthKey.split('-')
  const date = new Date(Number(yearStr), Number(monthStr) - 1 + delta, 1)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${year}-${month}`
}

export function formatMonthLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-')
  const date = new Date(Number(yearStr), Number(monthStr) - 1, 1)
  const label = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
  }).format(date)
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function formatShortDate(dateStr: string): string {
  const [, month, day] = dateStr.split('-')
  if (!day || !month) return dateStr
  return `${day}/${month}`
}

export function formatDayWithWeekday(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  if (!y || !m || !d) return dateStr
  const date = new Date(y, m - 1, d)
  const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' })
    .format(date)
    .replace('.', '')
  const cap = weekday.charAt(0).toUpperCase() + weekday.slice(1)
  return `${String(d).padStart(2, '0')} · ${cap}`
}

export function defaultDateForMonth(monthKey: string): string {
  const current = getCurrentMonthKey()
  if (monthKey === current) {
    return getTodayDateInput()
  }
  return `${monthKey}-10`
}

export function moveDateToMonth(dateStr: string, targetMonthKey: string): string {
  const [targetYearStr, targetMonthStr] = targetMonthKey.split('-')
  const targetYear = Number(targetYearStr)
  const targetMonth = Number(targetMonthStr)
  const dayPart = Number(dateStr.split('-')[2] || '10')
  const lastDayOfMonth = new Date(targetYear, targetMonth, 0).getDate()
  const clampedDay = Math.min(Math.max(dayPart, 1), lastDayOfMonth)
  return `${targetYearStr}-${targetMonthStr}-${String(clampedDay).padStart(2, '0')}`
}

export type DueState = 'paid' | 'overdue' | 'due_today' | 'due_soon' | 'upcoming'

export interface DueInfo {
  state: DueState
  daysDiff: number // negativo = atrasado, 0 = hoje, positivo = dias restantes
  label: string
}

export function getDueInfo(tx: Transaction, todayStr: string = getTodayDateInput()): DueInfo {
  if (tx.status === 'paid') {
    return {
      state: 'paid',
      daysDiff: 0,
      label: tx.type === 'income' ? 'Recebido' : 'Pago',
    }
  }

  const [ty, tm, td] = todayStr.split('-').map(Number)
  const [dy, dm, dd] = tx.date.split('-').map(Number)
  const todayMs = Date.UTC(ty, tm - 1, td)
  const dueMs = Date.UTC(dy, dm - 1, dd)
  const daysDiff = Math.round((dueMs - todayMs) / (1000 * 60 * 60 * 24))

  if (daysDiff < 0) {
    const abs = Math.abs(daysDiff)
    return {
      state: 'overdue',
      daysDiff,
      label: abs === 1 ? 'Venceu ontem' : `Atrasada há ${abs} dias`,
    }
  }

  if (daysDiff === 0) {
    return {
      state: 'due_today',
      daysDiff: 0,
      label: 'Vence hoje',
    }
  }

  if (daysDiff <= 3) {
    return {
      state: 'due_soon',
      daysDiff,
      label: daysDiff === 1 ? 'Vence amanhã' : `Vence em ${daysDiff} dias`,
    }
  }

  return {
    state: 'upcoming',
    daysDiff,
    label: `Vence em ${formatShortDate(tx.date)}`,
  }
}

export function getRemainingAmount(tx: Transaction): number {
  if (tx.status === 'paid') return 0
  const paid = tx.paidAmount ?? 0
  return Math.max(Math.round((tx.amount - paid) * 100) / 100, 0)
}

export function getTransactionMonthKey(tx: Transaction): string {
  if (tx.budgetMonth && /^\d{4}-\d{2}$/.test(tx.budgetMonth)) {
    return tx.budgetMonth
  }
  return tx.date.slice(0, 7)
}
