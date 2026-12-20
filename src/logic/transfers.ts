import type { Transaction, TransactionType } from '../types/finance'

/**
 * Movimentações internas (dinheiro que só muda de lugar): aplicação/resgate,
 * crédito do 13º/empréstimo do BB, pagamento da fatura do cartão e transferência
 * entre contas próprias. Ficam visíveis na lista, mas não somam em ganhos/gastos.
 */

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const TRANSFER_PATTERNS: RegExp[] = [
  // BB Rende Fácil (aplicação e resgate automáticos)
  /\brende facil\b/,
  // Aplicação/resgate em poupança, CDB, fundos
  /\b(aplicacao|aplic|resgate|resg)\b.*\b(poupanca|cdb|lci|lca|fundo|fundos|rende|invest\w*|renda fixa)\b/,
  /\b(poupanca|cdb|fundo|fundos)\b.*\b(aplicacao|aplic|resgate|resg)\b/,
  // Crédito/antecipação do 13º e empréstimos do BB (entrada e pagamento)
  /\b(contr|contratacao|pgto|pagto|pagamento)\b.*\bbb credito\b/,
  /\bbb credito\b.*\b(13|decimo|salario)\b/,
  // Pagamento da fatura do cartão (a despesa já está no cartão)
  /\b(pgto|pagto|pag|pagamento)\b.*\b(cartao|fatura|ourocard)\b/,
  /\bfatura\b.*\bcartao\b/,
  // Transferência entre contas do mesmo titular
  /\b(entre contas|mesma titularidade|mesmo titular|conta propria|contas proprias)\b/,
]

/** Descrição de extrato que indica movimentação interna (não é ganho nem gasto). */
export function looksLikeInternalTransfer(description: string): boolean {
  const text = normalize(description)
  if (!text) return false
  return TRANSFER_PATTERNS.some((re) => re.test(text))
}

/** Pix/TED/transferência genérica: só vira "entre contas" se tiver o par na outra conta. */
function looksLikeGenericTransfer(description: string): boolean {
  return /\b(pix|transf\w*|ted|doc)\b/.test(normalize(description))
}

interface PairCandidate {
  type: TransactionType
  amount: number
  date: string
  description: string
}

function dayNumber(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return Math.round(Date.UTC(y, (m || 1) - 1, d || 1) / 86_400_000)
}

/**
 * Índices de Pix/transferências entre contas próprias: uma saída e uma entrada
 * de mesmo valor, com até 1 dia de diferença, ambas com cara de transferência.
 * Cada lançamento forma no máximo um par.
 */
export function findOwnAccountPairs(items: PairCandidate[]): Set<number> {
  const result = new Set<number>()
  const byAmount = new Map<number, number[]>()
  items.forEach((it, i) => {
    if (!looksLikeGenericTransfer(it.description)) return
    const cents = Math.round(it.amount * 100)
    const list = byAmount.get(cents)
    if (list) list.push(i)
    else byAmount.set(cents, [i])
  })
  for (const indexes of byAmount.values()) {
    const outs = indexes.filter((i) => items[i].type === 'expense')
    const ins = indexes.filter((i) => items[i].type === 'income')
    for (const o of outs) {
      const match = ins.find(
        (i) => !result.has(i) && Math.abs(dayNumber(items[i].date) - dayNumber(items[o].date)) <= 1,
      )
      if (match !== undefined) {
        result.add(o)
        result.add(match)
      }
    }
  }
  return result
}

function isBankImported(t: Pick<Transaction, 'externalId'>): boolean {
  return Boolean(t.externalId?.startsWith('pluggy:'))
}

/**
 * Ids dos lançamentos que não entram nos totais. Vale o que o usuário marcou
 * (isTransfer true/false); sem marcação, lançamentos que vieram do banco são
 * reconhecidos pela descrição ou pelo par entre contas. Lançamentos manuais
 * só contam como transferência se marcados.
 */
export function getTransferIds(transactions: Transaction[]): Set<string> {
  const ids = new Set<string>()
  const unmarked: Transaction[] = []
  for (const t of transactions) {
    if (t.isTransfer === true) ids.add(t.id)
    else if (t.isTransfer === undefined && isBankImported(t)) {
      if (looksLikeInternalTransfer(t.description)) ids.add(t.id)
      else unmarked.push(t)
    }
  }
  for (const i of findOwnAccountPairs(unmarked)) ids.add(unmarked[i].id)
  return ids
}
