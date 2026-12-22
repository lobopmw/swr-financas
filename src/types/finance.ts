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
  goalId?: string // Meta vinculada (ex: retirada da reserva de emergência)
  /** Id do lançamento no banco (ex: "pluggy:<id>"). Evita importar o mesmo lançamento duas vezes. */
  externalId?: string
  /**
   * Movimentação interna (aplicação/resgate, pagamento da fatura, crédito do 13º,
   * Pix entre contas próprias): aparece na lista, mas não soma em ganhos/gastos.
   * Sem valor, lançamentos do banco são reconhecidos pela descrição (ver logic/transfers).
   */
  isTransfer?: boolean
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
  /** Liga as parcelas de uma mesma compra lançada à mão (ver logic/cardPurchase). */
  purchaseId?: string
  /** Id da compra no banco (ex: "pluggy:<id>"). Evita importar a mesma compra duas vezes. */
  externalId?: string
  createdAt: string
}

/** Categoria aprendida: descrições parecidas (mesma chave) caem sempre nesta categoria. */
export interface CategoryRule {
  /** Chave normalizada da descrição (ver descriptionKey em importParser). */
  id: string
  categoryId: string
  updatedAt: string
}

export interface CardStatementSummary {
  /** ID determinístico por mês da fatura (YYYY-MM). */
  id: string
  monthKey: string
  cardName: string
  cardBrand?: string
  /** true = prévia de fatura aberta (print do app); false = fatura fechada */
  isOpenInvoice: boolean
  /** Valor total da fatura atual (em reais) */
  invoiceTotal: number
  /** Data de vencimento oficial (YYYY-MM-DD) */
  dueDate?: string
  /** Melhor dia de compra (YYYY-MM-DD) */
  bestPurchaseDay?: string
  /** Fatura atrasada / saldo anterior em aberto */
  overdueAmount?: number
  /** Compras à vista */
  singlePurchasesTotal?: number
  /** Compras parceladas */
  installmentPurchasesTotal?: number
  /** Faturas parceladas */
  installmentInvoicesTotal?: number
  /** Créditos e pagamentos (valor negativo ou 0, ex: -400) */
  creditsAndPayments?: number
  /** Próximas faturas (comprometido futuro informado pelo banco) */
  nextInvoicesTotal?: number
  updatedAt: string
}

export type DebtType =
  | 'rotativo_cartao'
  | 'cheque_especial'
  | 'emprestimo'
  | 'financiamento'
  | 'outros'

export interface Debt {
  id: string
  name: string
  type: DebtType
  /** Saldo devedor em centavos inteiros. */
  balanceCents: number
  /** Taxa de juros nominal ao mês em basis points inteiros (ex: 13,76% = 1376). */
  monthlyRateBps: number
  /** CET ao ano em basis points inteiros (ex: 501,23% = 50123), opcional. */
  cetAnnualBps?: number
  /** Pagamento mínimo mensal em centavos inteiros. */
  minimumPaymentCents: number
  /** Dia do vencimento (1 a 31). */
  dueDay: number
  createdAt: string
}

export type GoalKind =
  | 'reserva_emergencia'
  | 'quitar_dividas'
  | 'viagem'
  | 'investir'
  | 'imovel'
  | 'outros'

export interface Goal {
  id: string
  name: string
  kind: GoalKind
  /** Valor-alvo em centavos inteiros. */
  targetCents: number
  /** Valor já guardado em centavos inteiros. */
  savedCents: number
  /** Prazo desejado no formato YYYY-MM (opcional). */
  deadlineMonth?: string
  /** Se verdadeiro, exibe alerta de proteção ao lançar saída vinculada à meta. */
  protected: boolean
  createdAt: string
}

export type NoteColor = 'amber' | 'sky' | 'emerald' | 'violet' | 'rose'

export interface NoteChecklistItem {
  id: string
  text: string
  done: boolean
}

export interface FinanceNote {
  id: string
  title: string
  body?: string
  color: NoteColor
  categoryLabel?: string
  targetLabel?: string
  /** Data agendada no Calendário (YYYY-MM-DD, opcional). */
  dueDate?: string
  /** Ativa alerta automático 14 dias (2 semanas) antes de dueDate. */
  alertTwoWeeksBefore?: boolean
  /** Valor estimado em centavos inteiros (opcional). */
  estimatedCents?: number
  pinned: boolean
  done: boolean
  checklist: NoteChecklistItem[]
  createdAt: string
  updatedAt: string
}

export interface BackupData {
  version: number
  exportedAt: string
  categories: Category[]
  transactions: Transaction[]
  cardItems?: CreditCardItem[]
  cardSummaries?: CardStatementSummary[]
  debts?: Debt[]
  goals?: Goal[]
  notes?: FinanceNote[]
  categoryRules?: CategoryRule[]
}
