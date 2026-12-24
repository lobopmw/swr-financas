import type { Category, TransactionType } from '../types/finance'
import { inferFinanceCategoryId, type ParsedImportItem } from './importParser'
import { callPluggyProxy } from './supabaseService'
import { withBankUpdatedAt } from '../logic/bankFreshness'
import { findOwnAccountPairs, looksLikeInternalTransfer } from '../logic/transfers'

/** Conta bancária devolvida pela Edge Function pluggy-proxy (campos já filtrados). */
export interface BankAccount {
  id: string
  itemId: string
  type: 'BANK' | 'CREDIT' | string
  subtype: string
  name: string
  number: string
  balance: number
  currencyCode: string
  creditLimit?: number | null
  availableCreditLimit?: number | null
  balanceDueDate?: string | null
  brand?: string | null
  /** Quando a conexão leu o banco pela última vez (preenchido no app). */
  bankUpdatedAt?: string | null
}

export interface BankConnection {
  id: string
  connectorName: string
  status: string
  lastUpdatedAt: string | null
  consentExpiresAt: string | null
  executionStatus?: string
  errorCode?: string | null
  products?: Record<string, string>
  accountCount?: number
}

/** Texto curto com o que a Pluggy informa sobre a conexão (para explicar lista vazia). */
export function describeConnection(c: BankConnection): string {
  const parts = [`status ${c.status || '?'}`]
  if (c.executionStatus) parts.push(`execução ${c.executionStatus}`)
  if (c.errorCode) parts.push(`erro ${c.errorCode}`)
  const products = Object.entries(c.products ?? {})
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ')
  if (products) parts.push(products)
  return parts.join(' · ')
}

interface BankTransaction {
  id: string
  date: string
  description: string
  amount: number
  type: 'DEBIT' | 'CREDIT'
  status: 'POSTED' | 'PENDING'
  category: string | null
  installmentNumber: number | null
  totalInstallments: number | null
  purchaseDate: string | null
}

export async function fetchBankAccounts(): Promise<{
  items: BankConnection[]
  accounts: BankAccount[]
}> {
  const data = await callPluggyProxy<{ items: BankConnection[]; accounts: BankAccount[] }>({
    action: 'accounts',
  })
  return { ...data, accounts: withBankUpdatedAt(data.accounts ?? [], data.items ?? []) }
}

export function isCreditCardAccount(account: BankAccount): boolean {
  return account.type === 'CREDIT' || account.subtype === 'CREDIT_CARD'
}

/**
 * Busca os lançamentos de uma conta no período e converte para o mesmo formato
 * do importador de OFX/CSV, para passar pela mesma tela de revisão.
 * Em cartão de crédito, pagamentos e estornos (CREDIT) ficam de fora: a fatura
 * só lista compras.
 */
export async function fetchBankTransactionsAsImport(
  account: BankAccount,
  from: string,
  to: string,
  categories: Category[],
): Promise<ParsedImportItem[]> {
  const { transactions } = await callPluggyProxy<{ transactions: BankTransaction[] }>({
    action: 'transactions',
    accountId: account.id,
    from,
    to,
  })
  const isCard = isCreditCardAccount(account)

  const items: ParsedImportItem[] = []
  for (const t of transactions) {
    const amount = Math.round(Math.abs(Number(t.amount)) * 100) / 100
    if (!Number.isFinite(amount) || amount === 0) continue
    if (isCard && t.type === 'CREDIT') continue

    const type: TransactionType = t.type === 'CREDIT' ? 'income' : 'expense'
    const description = (t.description || 'Lançamento bancário').replace(/\s+/g, ' ').trim()
    const installment =
      t.installmentNumber && t.totalInstallments && t.totalInstallments > 1
        ? `${t.installmentNumber}/${t.totalInstallments}`
        : undefined

    items.push({
      tempId: `pluggy-${t.id}`,
      externalId: `pluggy:${t.id}`,
      type,
      amount,
      description,
      date: (isCard && t.purchaseDate) || t.date,
      categoryId: inferFinanceCategoryId(description, type, categories),
      status: t.status === 'PENDING' ? 'pending' : 'paid',
      isCreditCard: isCard || undefined,
      installment,
      isTransfer: !isCard && looksLikeInternalTransfer(description) ? true : undefined,
    })
  }

  items.sort((a, b) => a.date.localeCompare(b.date))
  return items
}

/** Contas correntes/poupança (as que viram "Lançamentos do Mês"). */
export function isBankAccount(account: BankAccount): boolean {
  return !isCreditCardAccount(account)
}

/**
 * Busca de uma vez os lançamentos de todas as contas correntes no período.
 * Cada conta que falhar é ignorada com aviso, para uma não travar as outras.
 */
export async function fetchAllCheckingAsImport(
  accounts: BankAccount[],
  from: string,
  to: string,
  categories: Category[],
): Promise<{ items: ParsedImportItem[]; failedAccounts: string[] }> {
  const items: ParsedImportItem[] = []
  const failedAccounts: string[] = []
  for (const account of accounts.filter(isBankAccount)) {
    try {
      items.push(...(await fetchBankTransactionsAsImport(account, from, to, categories)))
    } catch {
      failedAccounts.push(account.name)
    }
  }
  // Pix/TED que sai de uma conta e entra na outra no mesmo valor = entre contas próprias.
  for (const i of findOwnAccountPairs(items)) items[i].isTransfer = true
  items.sort((a, b) => a.date.localeCompare(b.date))
  return { items, failedAccounts }
}
