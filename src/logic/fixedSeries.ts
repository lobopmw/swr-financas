import type { Transaction } from '../types/finance'

/**
 * Série de um lançamento fixo: as ocorrências mensais geradas a partir dele
 * (mesmo tipo, mesma descrição, marcadas como fixas).
 *
 * Ao editar o valor, a descrição ou a categoria de um fixo, dá para levar a
 * mudança para os próximos meses. Só são tocadas as ocorrências futuras que
 * ainda estão pendentes: nunca as pagas/recebidas (nem parcialmente), nunca as
 * que vieram do banco (externalId) e nunca transferências. Vencimento, mês no
 * Painel e status de cada ocorrência ficam como estão.
 */

/** Campos que, mudando, fazem sentido levar para os próximos meses. */
export interface FixedSeriesChanges {
  amount: number
  description: string
  categoryId: string
}

function normalizeDescription(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ')
}

function monthKeyOf(tx: Pick<Transaction, 'date' | 'budgetMonth'>): string {
  if (tx.budgetMonth && /^\d{4}-\d{2}$/.test(tx.budgetMonth)) return tx.budgetMonth
  return tx.date.slice(0, 7)
}

/** A edição de um fixo mudou algo que vale perguntar se vai para os próximos meses? */
export function fixedSeriesChanged(
  before: Pick<Transaction, 'isFixed' | 'amount' | 'description' | 'categoryId'>,
  after: Pick<Transaction, 'isFixed' | 'amount' | 'description' | 'categoryId'>,
): boolean {
  if (!before.isFixed || !after.isFixed) return false
  return (
    Math.round(before.amount * 100) !== Math.round(after.amount * 100) ||
    normalizeDescription(before.description) !== normalizeDescription(after.description) ||
    before.categoryId !== after.categoryId
  )
}

/**
 * Ids das próximas ocorrências da série de `original` que podem ser atualizadas.
 * `original` é o lançamento como estava ANTES da edição (a descrição pode ter mudado).
 */
export function findFutureSeriesIds(original: Transaction, transactions: Transaction[]): string[] {
  if (!original.isFixed) return []
  const key = normalizeDescription(original.description)
  const fromMonth = monthKeyOf(original)
  return transactions
    .filter(
      (t) =>
        t.id !== original.id &&
        t.isFixed &&
        t.type === original.type &&
        normalizeDescription(t.description) === key &&
        monthKeyOf(t) > fromMonth &&
        t.date.slice(0, 10) > original.date.slice(0, 10) &&
        t.status === 'pending' &&
        !t.paidAt &&
        !(t.paidAmount && t.paidAmount > 0) &&
        !t.externalId &&
        t.isTransfer !== true,
    )
    .map((t) => t.id)
}

/**
 * Leva valor, descrição e categoria para as próximas ocorrências pendentes da série.
 * Devolve a lista nova e quantas ocorrências mudaram.
 */
export function applyToFutureSeries(
  original: Transaction,
  changes: FixedSeriesChanges,
  transactions: Transaction[],
): { transactions: Transaction[]; updated: number } {
  const ids = new Set(findFutureSeriesIds(original, transactions))
  if (ids.size === 0) return { transactions, updated: 0 }
  return {
    transactions: transactions.map((t) =>
      ids.has(t.id)
        ? {
            ...t,
            amount: changes.amount,
            description: changes.description,
            categoryId: changes.categoryId,
          }
        : t,
    ),
    updated: ids.size,
  }
}

/** Meses (YYYY-MM) que já têm uma ocorrência da série de `original`, em qualquer status. */
export function findSeriesMonths(original: Transaction, transactions: Transaction[]): Set<string> {
  const key = normalizeDescription(original.description)
  return new Set(
    transactions
      .filter(
        (t) => t.isFixed && t.type === original.type && normalizeDescription(t.description) === key,
      )
      .map(monthKeyOf),
  )
}
