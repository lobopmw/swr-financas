import type { Category, TransactionType } from '../types/finance'
import { inferFinanceCategoryId, type ParsedImportItem } from './importParser'
import { callPluggyProxy } from './supabaseService'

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
  return callPluggyProxy({ action: 'accounts' })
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
      type,
      amount,
      description,
      date: (isCard && t.purchaseDate) || t.date,
      categoryId: inferFinanceCategoryId(description, type, categories),
      status: t.status === 'PENDING' ? 'pending' : 'paid',
      isCreditCard: isCard || undefined,
      installment,
    })
  }

  items.sort((a, b) => a.date.localeCompare(b.date))
  return items
}
