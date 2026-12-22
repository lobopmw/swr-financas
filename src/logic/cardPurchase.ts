// Compra parcelada no cartão, lançada à mão (mesmo arquivo pode ser usado na web e no APK).
import type { CardStatementSummary, CreditCardItem, Transaction } from '../types/finance'
import {
  formatCurrency,
  formatMonthLabel,
  getTransactionMonthKey,
  moveDateToMonth,
  shiftMonthKey,
} from '../utils/format.ts'

/**
 * Uma compra parcelada NÃO vira 12 faturas novas: cada parcela entra como item na
 * fatura do mês dela e soma no total dessa fatura. Se o mês ainda não tem fatura,
 * é criada uma prevista. Assim, quando a fatura real é importada (e substitui os
 * itens e o total do mês), a parcela não é contada duas vezes.
 */

export const MAX_PURCHASE_INSTALLMENTS = 24
const DEFAULT_CARD_NAME = 'Banco do Brasil'

export interface InstallmentPurchase {
  description: string
  /** Valor total da compra (em reais). */
  amount: number
  count: number
  categoryId: string
  /** Vencimento informado (YYYY-MM-DD). Fatura prevista usa o dia da fatura do cartão, se houver uma. */
  date: string
  /** Mês da primeira fatura (YYYY-MM). */
  firstMonth: string
  cardBrand?: string
}

export type InstallmentPurchaseResult =
  | { ok: false; error: string }
  | {
      ok: true
      transactions: Transaction[]
      cardItems: CreditCardItem[]
      cardName: string
      lastMonth: string
    }

const cents = (n: number) => Math.round(n * 100)
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
const pad2 = (n: number) => String(n).padStart(2, '0')

/** Divide em parcelas iguais; os centavos que sobram vão na primeira, para a soma fechar. */
export function splitInstallments(amount: number, count: number): number[] {
  const total = cents(amount)
  const base = Math.floor(total / count)
  const first = total - base * (count - 1)
  return Array.from({ length: count }, (_, i) => (i === 0 ? first : base) / 100)
}

function isInvoice(t: Transaction): boolean {
  return t.type === 'expense' && Boolean(t.isCreditCard) && t.isTransfer !== true
}

/** Fatura do mês: a do cartão pedido ou, sem ela, a maior (a mesma que a tela da fatura mostra). */
function findInvoice(list: Transaction[], monthKey: string, cardName?: string): Transaction | undefined {
  const inMonth = list
    .filter((t) => isInvoice(t) && getTransactionMonthKey(t) === monthKey)
    .sort((a, b) => b.amount - a.amount)
  return inMonth.find((t) => cardName && norm(t.description) === norm(cardName)) ?? inMonth[0]
}

/** Fatura de referência (nome e dia de vencimento): a do primeiro mês ou a do mês mais próximo. */
function findReferenceInvoice(list: Transaction[], firstMonth: string): Transaction | undefined {
  const current = findInvoice(list, firstMonth)
  if (current) return current
  const months = [...new Set(list.filter(isInvoice).map(getTransactionMonthKey))]
  const index = (mk: string) => Number(mk.slice(0, 4)) * 12 + Number(mk.slice(5, 7))
  const nearest = months.sort(
    (a, b) => Math.abs(index(a) - index(firstMonth)) - Math.abs(index(b) - index(firstMonth)),
  )[0]
  return nearest ? findInvoice(list, nearest) : undefined
}

/** Motivo para um lançamento existente não poder virar compra parcelada (null = pode). */
export function installmentConversionBlock(
  tx: Transaction,
  cardItems: CreditCardItem[],
): string | null {
  if (tx.externalId) {
    return 'Este lançamento veio do banco. Para parcelar, crie um lançamento novo.'
  }
  if (tx.status === 'paid' || (tx.paidAmount ?? 0) > 0) {
    return 'Este lançamento já tem pagamento registrado e não pode ser parcelado.'
  }
  const month = getTransactionMonthKey(tx)
  if (
    tx.isCreditCard &&
    cardItems.some((it) => it.monthKey === month && norm(it.cardName) === norm(tx.description))
  ) {
    return 'Esta é a fatura do cartão, com compras dentro. Para parcelar a fatura, use o botão de pagar.'
  }
  return null
}

function installmentNote(item: CreditCardItem): string {
  return `Inclui parcela ${item.installment} (${formatCurrency(item.amount)}) de ${item.description}`
}

/**
 * Lança a compra parcelada. `replacedIds` são os lançamentos que ela substitui
 * (o editado e, se for o caso, as cópias dele nos próximos meses).
 */
export function addInstallmentPurchase(
  purchase: InstallmentPurchase,
  transactions: Transaction[],
  cardItems: CreditCardItem[],
  replacedIds: Iterable<string> = [],
): InstallmentPurchaseResult {
  const { count, firstMonth } = purchase
  if (!Number.isInteger(count) || count < 2 || count > MAX_PURCHASE_INSTALLMENTS) {
    return { ok: false, error: `Escolha de 2 a ${MAX_PURCHASE_INSTALLMENTS} parcelas.` }
  }
  if (cents(purchase.amount) < count) {
    return { ok: false, error: 'O valor é pequeno demais para esse número de parcelas.' }
  }

  const replaced = new Set(replacedIds)
  const next = transactions.filter((t) => !replaced.has(t.id))
  const reference = findReferenceInvoice(next, firstMonth)
  const cardName = reference?.description || DEFAULT_CARD_NAME
  const nowIso = new Date().toISOString()
  const purchaseId = crypto.randomUUID()
  const items: CreditCardItem[] = []

  for (const [i, amount] of splitInstallments(purchase.amount, count).entries()) {
    const monthKey = shiftMonthKey(firstMonth, i)
    const date = moveDateToMonth(purchase.date, monthKey)
    const invoice = findInvoice(next, monthKey, cardName)
    if (invoice?.status === 'paid') {
      return {
        ok: false,
        error: `A fatura de ${formatMonthLabel(monthKey)} já está paga. Escolha outro mês para a primeira parcela.`,
      }
    }
    const item: CreditCardItem = {
      id: crypto.randomUUID(),
      monthKey,
      cardName: invoice?.description ?? cardName,
      description: purchase.description,
      amount,
      date,
      categoryId: purchase.categoryId,
      installment: `${pad2(i + 1)}/${pad2(count)}`,
      purchaseId,
      createdAt: nowIso,
    }
    items.push(item)
    const note = installmentNote(item)

    if (invoice) {
      next[next.indexOf(invoice)] = {
        ...invoice,
        amount: (cents(invoice.amount) + cents(amount)) / 100,
        rolloverNote: invoice.rolloverNote ? `${invoice.rolloverNote} · ${note}` : note,
      }
    } else {
      next.unshift({
        id: crypto.randomUUID(),
        type: 'expense',
        amount,
        description: cardName,
        categoryId: 'exp-cartao',
        date: moveDateToMonth(reference?.date ?? purchase.date, monthKey),
        status: 'pending',
        isFixed: false,
        isCreditCard: true,
        cardBrand: purchase.cardBrand,
        rolloverNote: note,
        createdAt: nowIso,
      })
    }
  }

  return {
    ok: true,
    transactions: next,
    cardItems: [...items, ...cardItems],
    cardName,
    lastMonth: shiftMonthKey(firstMonth, count - 1),
  }
}

/**
 * Desfaz uma compra parcelada: tira as parcelas das faturas ainda não pagas e
 * desconta do total delas. Faturas pagas ficam como estão. O total também não muda
 * quando é o oficial do banco (igual ao do resumo importado).
 */
export function removeInstallmentPurchase(
  purchaseId: string,
  transactions: Transaction[],
  cardItems: CreditCardItem[],
  cardSummaries: CardStatementSummary[] = [],
): { transactions: Transaction[]; cardItems: CreditCardItem[]; removed: number } {
  let nextTransactions = transactions
  const removedIds = new Set<string>()

  for (const item of cardItems) {
    if (item.purchaseId !== purchaseId) continue
    const invoice = findInvoice(nextTransactions, item.monthKey, item.cardName)
    if (invoice?.status === 'paid') continue
    removedIds.add(item.id)
    if (!invoice) continue

    const official = cardSummaries.find((s) => s.monthKey === item.monthKey)
    if (official && cents(official.invoiceTotal) === cents(invoice.amount)) continue

    const left = cents(invoice.amount) - cents(item.amount)
    if (left <= 0 && !invoice.paidAmount) {
      nextTransactions = nextTransactions.filter((t) => t.id !== invoice.id)
      continue
    }
    const note = installmentNote(item)
    const rolloverNote = (invoice.rolloverNote ?? '')
      .split(' · ')
      .filter((part) => part !== note)
      .join(' · ')
    nextTransactions = nextTransactions.map((t) =>
      t.id === invoice.id
        ? { ...t, amount: Math.max(left, 0) / 100, rolloverNote: rolloverNote || undefined }
        : t,
    )
  }

  return {
    transactions: nextTransactions,
    cardItems: cardItems.filter((it) => !removedIds.has(it.id)),
    removed: removedIds.size,
  }
}
