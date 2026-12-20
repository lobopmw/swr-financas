import { DEFAULT_CATEGORIES } from '../data/defaultCategories'
import { SEED_TRANSACTIONS } from '../data/seedTransactions'
import type {
  BackupData,
  CardStatementSummary,
  Category,
  CategoryRule,
  CreditCardItem,
  Debt,
  FinanceNote,
  Goal,
  Transaction,
} from '../types/finance'

const TRANSACTIONS_KEY = 'swr_financas_transactions_v2'
const CATEGORIES_KEY = 'swr_financas_categories_v2'
const CARD_ITEMS_KEY = 'swr_financas_card_items_v1'
const CARD_SUMMARIES_KEY = 'swr_financas_card_summaries_v1'
const DEBTS_KEY = 'swr_financas_debts_v1'
const GOALS_KEY = 'swr_financas_goals_v1'
const NOTES_KEY = 'swr_financas_notes_v1'
const THEME_KEY = 'swr_financas_theme_v1'
const NOTIFY_KEY = 'swr_financas_web_alerts_v1'
const AVATAR_KEY = 'swr_financas_avatar_v1'
const CATEGORY_RULES_KEY = 'swr_financas_category_rules_v1'
const BANK_LAST_SYNC_KEY = 'swr_financas_bank_last_sync_v1'
const BANK_ENABLED_KEY = 'swr_financas_bank_enabled_v1'

export function loadCategories(): Category[] {
  try {
    const raw = localStorage.getItem(CATEGORIES_KEY)
    if (!raw) return DEFAULT_CATEGORIES
    const parsed = JSON.parse(raw) as Category[]
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_CATEGORIES
    return parsed
  } catch {
    return DEFAULT_CATEGORIES
  }
}

export function saveCategories(categories: Category[]): void {
  localStorage.setItem(CATEGORIES_KEY, JSON.stringify(categories))
}

export function loadTransactions(): Transaction[] {
  try {
    const raw = localStorage.getItem(TRANSACTIONS_KEY)
    if (!raw) return SEED_TRANSACTIONS
    const parsed = JSON.parse(raw) as Transaction[]
    if (!Array.isArray(parsed)) return SEED_TRANSACTIONS
    return parsed
  } catch {
    return SEED_TRANSACTIONS
  }
}

export function saveTransactions(transactions: Transaction[]): void {
  localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(transactions))
}

export function loadCardItems(): CreditCardItem[] {
  try {
    const raw = localStorage.getItem(CARD_ITEMS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as CreditCardItem[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveCardItems(items: CreditCardItem[]): void {
  localStorage.setItem(CARD_ITEMS_KEY, JSON.stringify(items))
}

export function loadCardSummaries(): CardStatementSummary[] {
  try {
    const raw = localStorage.getItem(CARD_SUMMARIES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as CardStatementSummary[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveCardSummaries(summaries: CardStatementSummary[]): void {
  localStorage.setItem(CARD_SUMMARIES_KEY, JSON.stringify(summaries))
}

export function loadDebts(): Debt[] {
  try {
    const raw = localStorage.getItem(DEBTS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as Debt[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveDebts(debts: Debt[]): void {
  localStorage.setItem(DEBTS_KEY, JSON.stringify(debts))
}

export function loadGoals(): Goal[] {
  try {
    const raw = localStorage.getItem(GOALS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as Goal[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveGoals(goals: Goal[]): void {
  localStorage.setItem(GOALS_KEY, JSON.stringify(goals))
}

export function loadNotes(): FinanceNote[] {
  try {
    const raw = localStorage.getItem(NOTES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as FinanceNote[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveNotes(notes: FinanceNote[]): void {
  localStorage.setItem(NOTES_KEY, JSON.stringify(notes))
}

export function loadCategoryRules(): CategoryRule[] {
  try {
    const raw = localStorage.getItem(CATEGORY_RULES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as CategoryRule[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveCategoryRules(rules: CategoryRule[]): void {
  localStorage.setItem(CATEGORY_RULES_KEY, JSON.stringify(rules))
}

/** Data (YYYY-MM-DD) da última sincronização do banco neste aparelho. */
export function loadBankLastSync(): string | null {
  try {
    return localStorage.getItem(BANK_LAST_SYNC_KEY)
  } catch {
    return null
  }
}

export function saveBankLastSync(isoDate: string): void {
  localStorage.setItem(BANK_LAST_SYNC_KEY, isoDate)
}

/** true depois que "Conectar contas" funcionou neste aparelho (mostra o botão Sincronizar no Painel). */
export function loadBankEnabled(): boolean {
  try {
    return localStorage.getItem(BANK_ENABLED_KEY) === 'true'
  } catch {
    return false
  }
}

export function saveBankEnabled(enabled: boolean): void {
  localStorage.setItem(BANK_ENABLED_KEY, String(enabled))
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'dark' || saved === 'light') return saved
    return 'dark'
  } catch {
    return 'dark'
  }
}

export function saveTheme(theme: 'light' | 'dark'): void {
  localStorage.setItem(THEME_KEY, theme)
}

export function loadWebAlertsEnabled(): boolean {
  try {
    return localStorage.getItem(NOTIFY_KEY) === 'true'
  } catch {
    return false
  }
}

export function saveWebAlertsEnabled(enabled: boolean): void {
  localStorage.setItem(NOTIFY_KEY, String(enabled))
}

export function loadAvatar(): string {
  try {
    return localStorage.getItem(AVATAR_KEY) ?? ''
  } catch {
    return ''
  }
}

export function saveAvatar(dataUrl: string): void {
  if (dataUrl) {
    localStorage.setItem(AVATAR_KEY, dataUrl)
  } else {
    localStorage.removeItem(AVATAR_KEY)
  }
}

export function exportMonthCsv(
  monthKey: string,
  transactions: Transaction[],
  categories: Category[],
): void {
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]))
  const header = [
    'Vencimento',
    'Tipo',
    'Categoria',
    'Descrição',
    'Valor',
    'Status',
    'Data Pagamento',
    'Cartão de Crédito',
    'Fixo',
  ]
  const rows = transactions.map((t) => [
    t.date,
    t.type === 'income' ? 'Ganho' : 'Gasto',
    categoryMap.get(t.categoryId) ?? 'Outros',
    `"${t.description.replace(/"/g, '""')}"`,
    t.amount.toFixed(2).replace('.', ','),
    t.status === 'paid' ? 'Pago' : 'Pendente',
    t.paidAt ?? '',
    t.isCreditCard ? 'Sim' : 'Não',
    t.isFixed ? 'Sim' : 'Não',
  ])

  const csvContent = '\uFEFF' + [header.join(';'), ...rows.map((r) => r.join(';'))].join('\n')
  downloadFile(csvContent, `swr-financas-${monthKey}.csv`, 'text/csv;charset=utf-8;')
}

export function exportBackupJson(
  categories: Category[],
  transactions: Transaction[],
  cardItems: CreditCardItem[] = [],
  cardSummaries: CardStatementSummary[] = [],
): void {
  const backup: BackupData = {
    version: 3,
    exportedAt: new Date().toISOString(),
    categories,
    transactions,
    cardItems,
    cardSummaries,
  }
  const today = new Date().toISOString().slice(0, 10)
  downloadFile(
    JSON.stringify(backup, null, 2),
    `backup-swr-financas-${today}.json`,
    'application/json',
  )
}

export function parseBackupJson(text: string): BackupData {
  const parsed = JSON.parse(text) as Partial<BackupData>
  if (!Array.isArray(parsed.transactions) || !Array.isArray(parsed.categories)) {
    throw new Error('Arquivo de backup inválido.')
  }
  return {
    version: parsed.version ?? 2,
    exportedAt: parsed.exportedAt ?? new Date().toISOString(),
    categories: parsed.categories,
    transactions: parsed.transactions,
    cardItems: Array.isArray(parsed.cardItems) ? parsed.cardItems : [],
    cardSummaries: Array.isArray(parsed.cardSummaries) ? parsed.cardSummaries : [],
  }
}

function downloadFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
