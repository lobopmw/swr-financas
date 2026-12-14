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
  /** Parcela de committed/paid vinda de itens detalhados do cartão (evita dupla contagem no total geral). */
  cardItemsCommitted?: number
  cardItemsPaid?: number
  /** Verdadeiro se esta categoria contém fatura(s) de cartão de crédito no mês. */
  isCardCategory?: boolean
}

const round = (n: number) => Math.round(n * 100) / 100
const norm = (s: string) => s.trim().toLowerCase()

export function budgetLevel(pct: number): BudgetLevel {
  if (pct >= 100) return 'over'
  if (pct >= 80) return 'warn'
  return 'ok'
}

/**
 * Linhas de orçamento das categorias de despesa que têm limite, para os lançamentos de UM mês.
 * As compras da fatura do cartão do mês (monthCardItems) contam na categoria de cada compra;
 * viram "já pago" quando a fatura correspondente daquele cartão está paga.
 */
export function computeBudgets(
  monthList: Transaction[],
  categories: Category[],
  monthCardItems: CreditCardItem[] = [],
): BudgetRow[] {
  const cardInvoices = monthList.filter((t) => t.type === 'expense' && t.isCreditCard)
  const paidByCard = new Map<string, boolean>()
  for (const inv of cardInvoices) {
    const key = norm(inv.description)
    paidByCard.set(key, (paidByCard.get(key) ?? true) && inv.status === 'paid')
  }
  const singleCardPaid = cardInvoices.length === 1 && cardInvoices[0].status === 'paid'
  const isCardItemPaid = (cardName: string): boolean => {
    const key = norm(cardName)
    if (key && paidByCard.has(key)) return Boolean(paidByCard.get(key))
    return singleCardPaid
  }

  const rows: BudgetRow[] = []
  for (const category of categories) {
    if (category.type !== 'expense') continue
    const limit = Number(category.monthlyBudget) || 0
    if (limit <= 0) continue
    let paid = 0
    let committed = 0
    let hasCardInvoice = category.id === 'exp-cartao'
    for (const t of monthList) {
      if (t.type !== 'expense' || t.categoryId !== category.id) continue
      if (t.isCreditCard) hasCardInvoice = true
      committed += t.amount
      if (t.status === 'paid') paid += t.amount
      else if (t.paidAmount) paid += t.paidAmount
    }
    let cardItemsCommitted = 0
    let cardItemsPaid = 0
    for (const it of monthCardItems) {
      if (it.categoryId !== category.id) continue
      committed += it.amount
      cardItemsCommitted += it.amount
      if (isCardItemPaid(it.cardName)) {
        paid += it.amount
        cardItemsPaid += it.amount
      }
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
      cardItemsCommitted: round(cardItemsCommitted),
      cardItemsPaid: round(cardItemsPaid),
      isCardCategory: hasCardInvoice,
    })
  }
  return rows.sort((a, b) => b.usedPct - a.usedPct)
}

export function budgetTotals(rows: BudgetRow[]) {
  const limit = rows.reduce((s, r) => s + r.limit, 0)
  let committed = rows.reduce((s, r) => s + r.committed, 0)
  let paid = rows.reduce((s, r) => s + r.paid, 0)

  // Se o usuário definiu limite na categoria Cartão de Crédito E também em categorias
  // individuais (ex: Mercado), desconta no total geral os itens detalhados já cobertos pela fatura.
  const cardCatCommitted = rows.filter((r) => r.isCardCategory).reduce((s, r) => s + r.committed, 0)
  const cardCatPaid = rows.filter((r) => r.isCardCategory).reduce((s, r) => s + r.paid, 0)
  if (cardCatCommitted > 0) {
    const overlapCommitted = rows
      .filter((r) => !r.isCardCategory)
      .reduce((s, r) => s + (r.cardItemsCommitted ?? 0), 0)
    const overlapPaid = rows
      .filter((r) => !r.isCardCategory)
      .reduce((s, r) => s + (r.cardItemsPaid ?? 0), 0)
    committed -= Math.min(overlapCommitted, cardCatCommitted)
    paid -= Math.min(overlapPaid, cardCatPaid)
  }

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
export function setCategoryBudget(
  categories: Category[],
  categoryId: string,
  value: number | null,
): Category[] {
  const clean = value !== null && Number.isFinite(value) && value > 0 ? round(value) : undefined
  return categories.map((c) => {
    if (c.id !== categoryId) return c
    if (clean === undefined) {
      const rest = { ...c }
      delete rest.monthlyBudget
      return rest
    }
    return { ...c, monthlyBudget: clean }
  })
}
