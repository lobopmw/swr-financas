/**
 * Saldo da conta corrente (Open Finance) e saldo projetado no fim do mês.
 *
 * - Soma só contas correntes (BANK / CHECKING_ACCOUNT): cartão, poupança e
 *   investimento ficam de fora.
 * - Projeção = saldo atual + ganhos previstos ainda não recebidos do mês
 *   - contas do mês ainda não pagas (mesma regra do "A pagar no mês" do Painel:
 *   conta pelo mês em que aparece, inclusive atrasada movida para o mês; usa o
 *   que falta de pagamentos parciais; ignora transferências e itens pagos).
 * - O saldo fica guardado só neste aparelho (não vai para a nuvem).
 *
 * Lógica pura, idêntica no web e no APK.
 */

export interface BalanceAccountLike {
  id?: string
  type?: string
  subtype?: string
  name?: string
  number?: string
  balance?: unknown
  currencyCode?: string
}

export interface CheckingBalanceAccount {
  id: string
  name: string
  number: string
  balance: number
}

export interface BankBalanceSnapshot {
  /** Total das contas correntes. */
  total: number
  accounts: CheckingBalanceAccount[]
  /** Quando o app buscou o saldo (ms). */
  fetchedAt: number
}

export interface ProjectableTransaction {
  id: string
  type: 'income' | 'expense' | string
  amount: number
  status: 'paid' | 'pending' | string
  paidAmount?: number
  date: string
  budgetMonth?: string
  isTransfer?: boolean
}

export interface MonthProjection {
  /** Saldo atual da(s) conta(s) corrente(s). */
  balance: number
  /** Ganhos do mês ainda não recebidos. */
  receivable: number
  receivableCount: number
  /** Contas do mês ainda não pagas. */
  payable: number
  payableCount: number
  /** balance + receivable - payable */
  projected: number
}

const round2 = (v: number) => Math.round(v * 100) / 100

/** Conta corrente (não cartão, não poupança, não investimento). */
export function isCheckingAccount(a: BalanceAccountLike): boolean {
  if (a.type !== 'BANK') return false
  if (a.subtype !== 'CHECKING_ACCOUNT') return false
  // Só real: outra moeda não entra na soma.
  return !a.currencyCode || a.currencyCode === 'BRL'
}

/**
 * Resume o saldo das contas correntes. Devolve null quando nenhuma conta
 * corrente traz saldo numérico (por exemplo, função do servidor antiga).
 */
export function summarizeCheckingBalance(
  accounts: BalanceAccountLike[],
  fetchedAt: number,
): BankBalanceSnapshot | null {
  const out: CheckingBalanceAccount[] = []
  for (const a of accounts) {
    if (!isCheckingAccount(a)) continue
    if (typeof a.balance !== 'number' || !Number.isFinite(a.balance)) continue
    out.push({
      id: String(a.id ?? ''),
      name: String(a.name || 'Conta corrente'),
      number: String(a.number ?? ''),
      balance: round2(a.balance),
    })
  }
  if (out.length === 0) return null
  return {
    total: round2(out.reduce((s, a) => s + a.balance, 0)),
    accounts: out,
    fetchedAt,
  }
}

/** Mês em que o lançamento aparece no Painel (budgetMonth, senão a data). */
function monthOf(t: ProjectableTransaction): string {
  if (t.budgetMonth && /^\d{4}-\d{2}$/.test(t.budgetMonth)) return t.budgetMonth
  return t.date.slice(0, 7)
}

function remaining(t: ProjectableTransaction): number {
  if (t.status === 'paid') return 0
  return Math.max(round2(t.amount - (t.paidAmount ?? 0)), 0)
}

/**
 * Saldo projetado no fim do mês `monthKey` (YYYY-MM).
 * `ignoreIds`: transferências reconhecidas pela descrição (getTransferIds).
 */
export function projectMonthEnd(
  balance: number,
  transactions: ProjectableTransaction[],
  monthKey: string,
  ignoreIds: ReadonlySet<string> = new Set(),
): MonthProjection {
  let receivable = 0
  let receivableCount = 0
  let payable = 0
  let payableCount = 0
  for (const t of transactions) {
    if (t.isTransfer === true || ignoreIds.has(t.id)) continue
    if (t.status === 'paid') continue
    if (monthOf(t) !== monthKey) continue
    const left = remaining(t)
    if (left <= 0) continue
    if (t.type === 'income') {
      receivable += left
      receivableCount++
    } else {
      payable += left
      payableCount++
    }
  }
  receivable = round2(receivable)
  payable = round2(payable)
  return {
    balance: round2(balance),
    receivable,
    receivableCount,
    payable,
    payableCount,
    projected: round2(balance + receivable - payable),
  }
}

/** "agora mesmo", "há 5 min", "há 2 h", "há 3 dias". */
export function formatUpdatedAgo(fetchedAt: number, now: number): string {
  const diff = Math.max(0, now - fetchedAt)
  const min = Math.floor(diff / 60000)
  if (min < 1) return 'agora mesmo'
  if (min < 60) return `há ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `há ${h} h`
  const d = Math.floor(h / 24)
  return d === 1 ? 'há 1 dia' : `há ${d} dias`
}

/** Lê o saldo guardado com tolerância a dado velho/corrompido. */
export function parseBalanceSnapshot(raw: string | null): BankBalanceSnapshot | null {
  if (!raw) return null
  try {
    const data = JSON.parse(raw) as Partial<BankBalanceSnapshot>
    if (typeof data.fetchedAt !== 'number' || !Number.isFinite(data.fetchedAt)) return null
    if (typeof data.total !== 'number' || !Number.isFinite(data.total)) return null
    const accounts = Array.isArray(data.accounts)
      ? data.accounts.filter(
          (a): a is CheckingBalanceAccount =>
            Boolean(a) &&
            typeof a.name === 'string' &&
            typeof a.balance === 'number' &&
            Number.isFinite(a.balance),
        )
      : []
    if (accounts.length === 0) return null
    return {
      total: data.total,
      accounts: accounts.map((a) => ({
        id: String(a.id ?? ''),
        name: a.name,
        number: String(a.number ?? ''),
        balance: a.balance,
      })),
      fetchedAt: data.fetchedAt,
    }
  } catch {
    return null
  }
}
