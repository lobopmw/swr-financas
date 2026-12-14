export type TransactionType = 'income' | 'expense'

export type TransactionStatus = 'paid' | 'pending'

export type CategoryIconName =
  | 'wallet'
  | 'briefcase'
  | 'sparkles'
  | 'home'
  | 'shopping-cart'
  | 'car'
  | 'heart-pulse'
  | 'graduation-cap'
  | 'utensils'
  | 'shopping-bag'
  | 'credit-card'
  | 'phone'
  | 'zap'
  | 'tag'

export interface Category {
  id: string
  name: string
  type: TransactionType
  color: string
  icon: CategoryIconName
  active: boolean
  monthlyBudget?: number // Limite de gasto por mês (só despesas). Vazio = sem orçamento.
}

export interface Transaction {
  id: string
  type: TransactionType
  amount: number
  description: string
  categoryId: string
  date: string // Data de vencimento real (YYYY-MM-DD)
  budgetMonth?: string // Mês em que aparece no Painel (YYYY-MM) quando adiada para outro mês
  status: TransactionStatus
  isFixed: boolean
  paidAt?: string // Data efetiva do pagamento (YYYY-MM-DD)
  paidAmount?: number // Para pagamentos parciais mantidos em aberto na mesma fatura
  isCreditCard?: boolean
  cardBrand?: string // Ex: 'VISA', 'Mastercard'
  rolloverNote?: string // Ex: 'Inclui R$ 5.000,00 remanescente da fatura de Dezembro/2026'
  createdAt: string
}

export interface CreditCardItem {
  id: string
  monthKey: string // YYYY-MM da fatura
  cardName: string
  description: string
  amount: number
  date: string // YYYY-MM-DD da compra
  categoryId: string
  installment?: string
  createdAt: string
}

export interface BackupData {
  version: number
  exportedAt: string
  categories: Category[]
  transactions: Transaction[]
  cardItems?: CreditCardItem[]
}
