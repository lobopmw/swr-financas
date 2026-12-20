import type { Transaction, TransactionType } from '../types/finance'

/**
 * Casamento "previsto ↔ banco": o que você lançou como "a pagar"/"a receber"
 * (inclusive fixos) é confirmado pelo lançamento real que veio do banco, em vez
 * de virar um lançamento duplicado.
 *
 * - Valor igual (diferença de centavos) e data até 3 dias: casa sozinho.
 * - Valor diferente, mas mesma categoria ou descrição parecida e data até 3 dias:
 *   vira só uma sugestão, que você confirma na revisão.
 * - Transferências (isTransfer) nunca casam.
 * - Cada previsto casa com um único lançamento do banco (o de data mais próxima).
 */

export const MATCH_MAX_DAYS = 3
/** Diferença máxima, em reais, para considerar o valor igual. */
export const MATCH_AMOUNT_TOLERANCE = 0.05

export interface BankItemForMatch {
  type: TransactionType
  amount: number
  date: string
  description: string
  categoryId?: string
  isTransfer?: boolean
}

export interface PlannedMatchResult {
  /** Índice do item do banco → id do previsto que casa sozinho (valor igual). */
  exact: Map<number, string>
  /** Índice do item do banco → id do previsto sugerido (valor diferente). */
  suggestions: Map<number, string>
}

/** Como confirmar um previsto com o lançamento do banco (vai para o App gravar). */
export interface PlannedMatchConfirm {
  plannedId: string
  externalId?: string
  /** Data real do banco (YYYY-MM-DD). */
  paidAt: string
  /** Valor real do banco. */
  amount: number
}

function dayNumber(date: string): number {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number)
  return Math.round(Date.UTC(y, (m || 1) - 1, d || 1) / 86_400_000)
}

function words(text: string): Set<string> {
  const norm = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
  const stop = new Set(['pagamento', 'pagto', 'pgto', 'recebido', 'enviado', 'conta', 'banco', 'brasil', 'para', 'transferencia'])
  return new Set(norm.split(/\s+/).filter((w) => w.length >= 4 && !/^\d+$/.test(w) && !stop.has(w)))
}

function descriptionsLookAlike(a: string, b: string): boolean {
  const wa = words(a)
  for (const w of words(b)) if (wa.has(w)) return true
  return false
}

function isGenericCategory(categoryId: string | undefined): boolean {
  return !categoryId || categoryId.endsWith('-outros')
}

/** Previsto que ainda espera o banco: pendente, sem id do banco, não é transferência. */
export function isPendingPlanned(t: Transaction): boolean {
  return t.status === 'pending' && !t.externalId && t.isTransfer !== true
}

interface Pair {
  item: number
  planned: string
  days: number
  diff: number
}

/** Atribui pares do mais próximo (data, depois valor) para o mais distante, sem repetir lados. */
function assign(pairs: Pair[], usedItems: Set<number>, usedPlanned: Set<string>): Map<number, string> {
  const out = new Map<number, string>()
  pairs.sort((a, b) => a.days - b.days || a.diff - b.diff || a.item - b.item)
  for (const p of pairs) {
    if (usedItems.has(p.item) || usedPlanned.has(p.planned)) continue
    usedItems.add(p.item)
    usedPlanned.add(p.planned)
    out.set(p.item, p.planned)
  }
  return out
}

export function matchPlanned(items: BankItemForMatch[], existing: Transaction[]): PlannedMatchResult {
  const planned = existing.filter(isPendingPlanned)
  const exactPairs: Pair[] = []
  const suggestionPairs: Pair[] = []

  items.forEach((it, i) => {
    if (it.isTransfer) return
    const itemDay = dayNumber(it.date)
    for (const p of planned) {
      if (p.type !== it.type) continue
      const days = Math.abs(dayNumber(p.date) - itemDay)
      if (days > MATCH_MAX_DAYS) continue
      const diff = Math.abs(p.amount - it.amount)
      if (diff <= MATCH_AMOUNT_TOLERANCE) {
        exactPairs.push({ item: i, planned: p.id, days, diff })
      } else if (
        (!isGenericCategory(p.categoryId) && p.categoryId === it.categoryId) ||
        descriptionsLookAlike(p.description, it.description)
      ) {
        suggestionPairs.push({ item: i, planned: p.id, days, diff })
      }
    }
  })

  const usedItems = new Set<number>()
  const usedPlanned = new Set<string>()
  const exact = assign(exactPairs, usedItems, usedPlanned)
  const suggestions = assign(suggestionPairs, usedItems, usedPlanned)
  return { exact, suggestions }
}

/** Grava a confirmação do banco no previsto: vira pago/recebido com a data e o valor reais. */
export function applyPlannedMatches(transactions: Transaction[], matches: PlannedMatchConfirm[]): Transaction[] {
  if (matches.length === 0) return transactions
  const byId = new Map(matches.map((m) => [m.plannedId, m]))
  return transactions.map((t) => {
    const m = byId.get(t.id)
    if (!m) return t
    return {
      ...t,
      status: 'paid',
      paidAt: m.paidAt,
      amount: m.amount,
      paidAmount: undefined,
      externalId: m.externalId ?? t.externalId,
    }
  })
}

/**
 * Previstos do mês que o banco ainda não confirmou e já deveriam ter caído:
 * data vencida ou chegando em até 3 dias. Mais antigos primeiro.
 */
export function getUnconfirmedPlanned(monthTransactions: Transaction[], today: string): Transaction[] {
  const limit = dayNumber(today) + MATCH_MAX_DAYS
  return monthTransactions
    .filter((t) => isPendingPlanned(t) && dayNumber(t.date) <= limit)
    .sort((a, b) => a.date.localeCompare(b.date))
}
