// Orçamento por categoria (mesmo arquivo na web e no APK).
import type { Category, CreditCardItem, Transaction } from '../types/finance'

export type BudgetLevel = 'ok' | 'warn' | 'over'

export interface BudgetRow {
  category: Category
  limit: number
  /** Já pago neste mês. */
  paid: number
  /** Tudo do mês, pago + a pagar (o que vai ter saído no fim do mês). */
  committed: number
  /** Limite − já pago. */
  currentBalance: number
  /** Limite − tudo do mês (pago + a pagar). */
  forecastBalance: number
  /** committed / limit, em %. */
  usedPct: number
  level: BudgetLevel
}

const round = (n: number) => Math.round(n * 100) / 100

export function budgetLevel(pct: number): BudgetLevel {
  if (pct >= 100) return 'over'
  if (pct >= 80) return 'warn'
  return 'ok'
}

/**
 * Linhas de orçamento das categorias de despesa que têm limite, para os lançamentos de UM mês.
 * As compras da fatura do cartão do mês (monthCardItems) contam na categoria de cada compra;
 * viram "já pago" quando a fatura do mês está paga.
 */
export function computeBudgets(
  monthList: Transaction[],
  categories: Category[],
  monthCardItems: CreditCardItem[] = [],
): BudgetRow[] {
  const invoicePaid = monthList.some((t) => t.type === 'expense' && t.isCreditCard && t.status === 'paid')
  const rows: BudgetRow[] = []
  for (const category of categories) {
    if (category.type !== 'expense') continue
    const limit = Number(category.monthlyBudget) || 0
    if (limit <= 0) continue
    let paid = 0
    let committed = 0
    for (const t of monthList) {
      if (t.type !== 'expense' || t.categoryId !== category.id) continue
      committed += t.amount
      if (t.status === 'paid') paid += t.amount
      else if (t.paidAmount) paid += t.paidAmount
    }
    for (const it of monthCardItems) {
      if (it.categoryId !== category.id) continue
      committed += it.amount
      if (invoicePaid) paid += it.amount
    }
    const usedPct = (committed / limit) * 100
    rows.push({
      category,
      limit,
      paid: round(paid),
      committed: round(committed),
      currentBalance: round(limit - paid),
      forecastBalance: round(limit - committed),
      usedPct,
      level: budgetLevel(usedPct),
    })
  }
  return rows.sort((a, b) => b.usedPct - a.usedPct)
}

export function budgetTotals(rows: BudgetRow[]) {
  const limit = rows.reduce((s, r) => s + r.limit, 0)
  const committed = rows.reduce((s, r) => s + r.committed, 0)
  const paid = rows.reduce((s, r) => s + r.paid, 0)
  const usedPct = limit > 0 ? (committed / limit) * 100 : 0
  return {
    limit: round(limit),
    committed: round(committed),
    paid: round(paid),
    forecastBalance: round(limit - committed),
    usedPct,
    level: budgetLevel(usedPct),
    attention: rows.filter((r) => r.level !== 'ok').length,
  }
}

/** Atualiza (ou remove, com 0/vazio) o limite de uma categoria. */
export function setCategoryBudget(categories: Category[], id: string, value: number | null): Category[] {
  return categories.map((c) => {
    if (c.id !== id) return c
    const next = { ...c }
    if (value && value > 0) next.monthlyBudget = round(value)
    else delete next.monthlyBudget
    return next
  })
}
