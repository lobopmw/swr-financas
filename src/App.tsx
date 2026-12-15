import {
  Bell,
  BellRing,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Copy,
  CreditCard,
  Database,
  Download,
  ExternalLink,
  EyeOff,
  FileUp,
  FolderCog,
  Landmark,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Plus,
  Settings,
  Shield,
  ShoppingCart,
  Sparkles,
  Sun,
  Target,
  Trash2,
  Upload,
  X,
  SquarePlus,
  PiggyBank,
  CalendarDays,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AdminUsersModal } from './components/AdminUsersModal'
import { usePendingUsers } from './hooks/usePendingUsers'
import { AiAssistantDrawer, type AssistantUndoSnapshot } from './components/AiAssistantDrawer'
import { AuthGateScreen } from './components/AuthGateScreen'
import { BudgetMiniCard, BudgetsView } from './components/BudgetsView'
import { CalendarView } from './components/CalendarView'
import { MonthReportCard } from './components/MonthReportCard'
import { setCategoryBudget } from './logic/budget'
import { CategoryBreakdown } from './components/CategoryBreakdown'
import { CategoryManagerModal } from './components/CategoryManagerModal'
import { CreditCardSpotlight } from './components/CreditCardSpotlight'
import { CreditCardStatementView } from './components/CreditCardStatementView'
import { DebtsView } from './components/DebtsView'
import { DueAlertsDrawer } from './components/DueAlertsBanner'
import { GoalsView } from './components/GoalsView'
import { HiddenExpensesView } from './components/HiddenExpensesView'
import { PayTransactionModal, type PayConfirmPayload } from './components/PayTransactionModal'
import { ProfileModal } from './components/ProfileModal'
import { SettingsModal } from './components/SettingsModal'
import { SmartImportModal, type ImportDestination } from './components/SmartImportModal'
import { SummaryCards } from './components/SummaryCards'
import { InstallAppModal, InstallHint, PwaStatusBanners, type PwaAccent } from './pwa/PwaUi'
import { SwrLogo } from './components/SwrLogo'
import { TransactionList, type ListFilter } from './components/TransactionList'
import { TransactionModal } from './components/TransactionModal'
import type { AssistantAction } from './services/aiAssistantService'
import {
  clearLegacyGeminiApiKey,
  takeLegacyGeminiApiKey,
  type StatementMeta,
} from './services/geminiService'
import { inferFinanceCategoryId } from './services/importParser'
import {
  exportBackupJson,
  exportMonthCsv,
  loadAvatar,
  loadCardItems,
  loadCategories,
  loadDebts,
  loadGoals,
  loadTheme,
  loadTransactions,
  loadWebAlertsEnabled,
  parseBackupJson,
  saveAvatar,
  saveCardItems,
  saveCategories,
  saveDebts,
  saveGoals,
  saveTheme,
  saveTransactions,
  saveWebAlertsEnabled,
} from './services/storage'
import {
  downloadFinanceCloudBackup,
  fetchMyProfile,
  getStoredAuthSession,
  signOutAccount,
  updateMyFullName,
  getFinanceCloudUpdatedAt,
  loadFinanceSyncBase,
  putFinanceCloudBackup,
  saveFinanceSyncBase,
  type FinanceCloudPayload,
  type AuthSession,
  setMyGeminiKey,
} from './services/supabaseService'
import {
  financeFingerprint,
  runFinanceSync,
  type FinanceSnapshot,
  type FinanceSyncIO,
} from './services/financeSync'
import type { Category, CreditCardItem, Debt, Goal, Transaction, TransactionType } from './types/finance'
import {
  formatCurrency,
  formatMonthLabel,
  getCurrentMonthKey,
  getDueInfo,
  getRemainingAmount,
  getTransactionMonthKey,
  moveDateToMonth,
  shiftMonthKey,
} from './utils/format'

const FIN_URL = 'https://financas.swrdev.com.br/'
const PWA_ACCENT: PwaAccent = {
  btn: 'bg-blue-600 hover:bg-blue-700',
  text: 'text-blue-700 dark:text-blue-400',
  soft: 'bg-blue-500/15',
}

export default function App() {
  const [authSession, setAuthSession] = useState<AuthSession | null>(getStoredAuthSession)
  const [authChecking, setAuthChecking] = useState<boolean>(() => {
    const stored = getStoredAuthSession()
    return Boolean(stored && !stored.profile?.isActive)
  })
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle')
  const [syncError, setSyncError] = useState<string | null>(null)
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false)
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false)
  const [isAlertsDrawerOpen, setIsAlertsDrawerOpen] = useState(false)
  const [isAssistantOpen, setIsAssistantOpen] = useState(false)
  const [isInstallOpen, setIsInstallOpen] = useState(false)
  const [isImportModalOpen, setIsImportModalOpen] = useState(false)
  const [importDefaultDest, setImportDefaultDest] = useState<ImportDestination>('credit_card')
  const [activeView, setActiveView] = useState<'dashboard' | 'card_statement' | 'budgets' | 'calendar' | 'hidden_expenses' | 'debts' | 'goals'>('dashboard')
  const [showCardAddForm, setShowCardAddForm] = useState(false)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isBackupMenuOpen, setIsBackupMenuOpen] = useState(false)
  const [openSidebarSection, setOpenSidebarSection] = useState<
    'dados' | 'sistema' | 'ecossistema' | null
  >(null)
  const toggleSidebarSection = (sec: 'dados' | 'sistema' | 'ecossistema') =>
    setOpenSidebarSection((cur) => (cur === sec ? null : sec))
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [avatarDataUrl, setAvatarDataUrl] = useState<string>(loadAvatar)

  const [monthKey, setMonthKey] = useState<string>(getCurrentMonthKey)
  const [categories, setCategories] = useState<Category[]>(loadCategories)
  const [transactions, setTransactions] = useState<Transaction[]>(loadTransactions)
  const [cardItems, setCardItems] = useState<CreditCardItem[]>(loadCardItems)
  const [debts, setDebts] = useState<Debt[]>(loadDebts)
  const [goals, setGoals] = useState<Goal[]>(loadGoals)
  const [theme, setTheme] = useState<'light' | 'dark'>(loadTheme)
  const [webAlertsEnabled, setWebAlertsEnabled] = useState<boolean>(loadWebAlertsEnabled)
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission))

  const [filter, setFilter] = useState<ListFilter>('all')
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null)

  const [isTxModalOpen, setIsTxModalOpen] = useState(false)
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null)
  const [payingTransaction, setPayingTransaction] = useState<Transaction | null>(null)
  const [isCatModalOpen, setIsCatModalOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const notifiedOnceRef = useRef(false)
  const initialCloudPullDoneRef = useRef(false)

  const showToast = useCallback((message: string) => {
    setToast(message)
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev))
    }, 3800)
  }, [])

  useEffect(() => {
    saveTheme(theme)
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  useEffect(() => {
    if (!authSession) {
      setAuthChecking(false)
      return
    }
    let cancelled = false
    fetchMyProfile(authSession)
      .then((profile) => {
        if (!cancelled) {
          setAuthSession((prev) => (prev ? { ...prev, profile } : null))
        }
      })
      .catch(() => {
        // mantém sessão offline se houver falha de rede
      })
      .finally(() => {
        if (!cancelled) setAuthChecking(false)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const isAuthorized = Boolean(authSession && authSession.profile?.isActive)
  const isAdmin = isAuthorized && authSession?.profile?.role === 'admin'
  const { pendingCount: pendingUsersCount, refreshPending } = usePendingUsers(authSession, isAdmin, (newOnes) => {
    const who = newOnes.length === 1 ? newOnes[0].fullName || newOnes[0].email : `${newOnes.length} pessoas`
    showToast(`Nova solicitação de acesso: ${who}. Veja em Usuários (Admin).`)
  })
  // A IA roda no servidor (Edge Function gemini-proxy): basta estar logado e aprovado.
  const hasGeminiKey = isAuthorized

  // Migração: chave antiga guardada no navegador vai para o servidor e é apagada daqui.
  useEffect(() => {
    if (!isAuthorized || !authSession) return
    const legacyKey = takeLegacyGeminiApiKey()
    if (!legacyKey) return
    setMyGeminiKey(authSession, legacyKey)
      .then(() => clearLegacyGeminiApiKey())
      .catch(() => {})
  }, [isAuthorized, authSession])

  // Estado atual para o motor de sincronização (sem esperar novo render).
  const localSnapRef = useRef<FinanceCloudPayload>({
    version: 3,
    updatedAt: '',
    categories,
    transactions,
    cardItems,
    debts,
    goals,
    avatarDataUrl: avatarDataUrl || undefined,
  })
  localSnapRef.current = {
    version: 3,
    updatedAt: '',
    categories,
    transactions,
    cardItems,
    debts,
    goals,
    avatarDataUrl: avatarDataUrl || undefined,
  }
  const syncRunningRef = useRef(false)
  const syncPendingRef = useRef(false)

  const runCloudSync = useCallback(async (manual = false) => {
    // Sempre a sessão mais recente salva (o token pode ter sido renovado).
    const auth = getStoredAuthSession()
    if (!auth || !auth.profile?.isActive) return
    if (syncRunningRef.current) {
      syncPendingRef.current = true
      return
    }
    syncRunningRef.current = true
    const userId = auth.userId
    const io: FinanceSyncIO = {
      getRemoteUpdatedAt: () => getFinanceCloudUpdatedAt(auth),
      getRemote: async () => {
        const res = await downloadFinanceCloudBackup(auth)
        return { exists: res.found, updatedAt: res.updatedAt, snapshot: res.payload as FinanceSnapshot | null }
      },
      putRemote: (snap, expected) => putFinanceCloudBackup(auth, snap as unknown as FinanceCloudPayload, expected),
      getLocal: async () => localSnapRef.current as unknown as FinanceSnapshot,
      applyLocal: async (snap, expectedFp) => {
        if (financeFingerprint(localSnapRef.current as unknown as FinanceSnapshot) !== expectedFp) return false
        const next = snap as unknown as FinanceCloudPayload
        localSnapRef.current = next
        setCategories(next.categories)
        setTransactions(next.transactions)
        setCardItems(Array.isArray(next.cardItems) ? next.cardItems : [])
        setDebts(Array.isArray(next.debts) ? next.debts : [])
        setGoals(Array.isArray(next.goals) ? next.goals : [])
        setAvatarDataUrl(next.avatarDataUrl ?? '')
        return true
      },
      getBase: async () => {
        const b = loadFinanceSyncBase(userId)
        return { snapshot: b.snapshot as unknown as FinanceSnapshot | null, remoteUpdatedAt: b.remoteUpdatedAt }
      },
      setBase: async (snap, at) => saveFinanceSyncBase(userId, snap as unknown as FinanceCloudPayload, at),
    }
    if (manual) setSyncStatus('syncing')
    try {
      do {
        syncPendingRef.current = false
        await runFinanceSync(io)
      } while (syncPendingRef.current)
      setSyncStatus('synced')
      setSyncError(null)
    } catch (err) {
      // sem rede ou conflito persistente: tenta de novo no próximo ciclo
      setSyncStatus('error')
      setSyncError(err instanceof Error ? err.message : 'Erro ao sincronizar na nuvem.')
      if (manual) throw err
    } finally {
      syncRunningRef.current = false
    }
  }, [])

  // Sincroniza ao entrar, ao voltar para a aba e a cada 20s (igual ao APK)
  useEffect(() => {
    if (!isAuthorized || !authSession) return
    initialCloudPullDoneRef.current = true
    setSyncStatus('syncing')
    void runCloudSync()

    const tick = () => {
      if (document.visibilityState === 'visible') void runCloudSync()
    }
    window.addEventListener('focus', tick)
    document.addEventListener('visibilitychange', tick)
    const interval = window.setInterval(tick, 20_000)
    return () => {
      window.removeEventListener('focus', tick)
      document.removeEventListener('visibilitychange', tick)
      window.clearInterval(interval)
    }
  }, [isAuthorized, authSession?.userId, runCloudSync]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    saveTransactions(transactions)
  }, [transactions])

  useEffect(() => {
    saveCategories(categories)
  }, [categories])

  useEffect(() => {
    saveAvatar(avatarDataUrl)
  }, [avatarDataUrl])

  useEffect(() => {
    saveDebts(debts)
  }, [debts])

  useEffect(() => {
    saveGoals(goals)
  }, [goals])

  function handleSaveGoal(data: Omit<Goal, 'id' | 'createdAt'>, editingId?: string) {
    if (editingId) {
      setGoals((prev) => prev.map((g) => (g.id === editingId ? { ...g, ...data } : g)))
      showToast('Meta atualizada.')
    } else {
      const created: Goal = {
        ...data,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      }
      setGoals((prev) => [created, ...prev])
      showToast('Meta criada.')
    }
  }

  function handleDeleteGoal(id: string) {
    setGoals((prev) => prev.filter((g) => g.id !== id))
    showToast('Meta removida.')
  }

  function handleAdjustGoalSaved(id: string, deltaCents: number) {
    setGoals((prev) =>
      prev.map((g) =>
        g.id === id ? { ...g, savedCents: Math.max(0, g.savedCents + deltaCents) } : g,
      ),
    )
    showToast(deltaCents >= 0 ? 'Aporte registrado na meta!' : 'Retirada registrada na meta.')
  }

  function handleSaveDebt(data: Omit<Debt, 'id' | 'createdAt'>, editingId?: string) {
    if (editingId) {
      setDebts((prev) => prev.map((d) => (d.id === editingId ? { ...d, ...data } : d)))
      showToast('Dívida atualizada.')
    } else {
      const created: Debt = {
        ...data,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      }
      setDebts((prev) => [created, ...prev])
      showToast('Dívida cadastrada.')
    }
  }

  function handleDeleteDebt(id: string) {
    setDebts((prev) => prev.filter((d) => d.id !== id))
    showToast('Dívida removida.')
  }

  useEffect(() => {
    saveCardItems(cardItems)
  }, [cardItems])

  // Depois de qualquer alteração local: sincroniza (baixa, mescla e envia)
  useEffect(() => {
    if (!isAuthorized || !initialCloudPullDoneRef.current) return
    const timer = window.setTimeout(() => void runCloudSync(), 1200)
    return () => window.clearTimeout(timer)
  }, [categories, transactions, avatarDataUrl, cardItems, debts, goals, isAuthorized, runCloudSync])

  useEffect(() => {
    saveWebAlertsEnabled(webAlertsEnabled)
  }, [webAlertsEnabled])

  async function handleManualSync() {
    if (!authSession) return
    setSyncStatus('syncing')
    setSyncError(null)
    try {
      await runCloudSync(true)
      setSyncStatus('synced')
      showToast('Dados sincronizados no Supabase!')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao sincronizar.'
      setSyncStatus('error')
      setSyncError(msg)
      showToast(msg)
    }
  }

  async function handleSaveProfile(fullName: string, nextAvatar: string) {
    if (!authSession) return
    const updatedProfile = await updateMyFullName(authSession, fullName)
    setAuthSession((prev) => (prev ? { ...prev, profile: updatedProfile } : null))
    setAvatarDataUrl(nextAvatar)
    showToast('Perfil atualizado!')
  }

  async function handleSignOut() {
    await signOutAccount()
    initialCloudPullDoneRef.current = false
    setAuthSession(null)
    setSyncStatus('idle')
    setSyncError(null)
    setIsMobileMenuOpen(false)
  }

  const monthTransactions = useMemo(
    () => transactions.filter((t) => getTransactionMonthKey(t) === monthKey),
    [transactions, monthKey],
  )

  const creditCardsInMonth = useMemo(
    () => monthTransactions.filter((t) => t.type === 'expense' && t.isCreditCard),
    [monthTransactions],
  )

  const monthCardItems = useMemo(
    () => cardItems.filter((it) => it.monthKey === monthKey),
    [cardItems, monthKey],
  )

  const otherMonthsWithCardItems = useMemo(() => {
    const counts = new Map<string, number>()
    for (const it of cardItems) {
      if (it.monthKey === monthKey) continue
      counts.set(it.monthKey, (counts.get(it.monthKey) ?? 0) + 1)
    }
    return Array.from(counts.entries())
      .map(([mk, count]) => ({ monthKey: mk, count }))
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey))
  }, [cardItems, monthKey])

  const alertTransactions = useMemo(() => {
    return transactions
      .filter((t) => {
        if (t.type !== 'expense' || t.status === 'paid') return false
        const due = getDueInfo(t)
        return due.state === 'overdue' || due.state === 'due_today' || due.state === 'due_soon'
      })
      .sort((a, b) => a.date.localeCompare(b.date))
  }, [transactions])

  useEffect(() => {
    if (
      isAuthorized &&
      !notifiedOnceRef.current &&
      webAlertsEnabled &&
      notificationPermission === 'granted' &&
      alertTransactions.length > 0
    ) {
      notifiedOnceRef.current = true
      sendWebNotification(alertTransactions)
    }
  }, [isAuthorized, webAlertsEnabled, notificationPermission, alertTransactions])

  function sendWebNotification(items: Transaction[]) {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    if (items.length === 0) return

    const first = items[0]
    const due = getDueInfo(first)
    const body =
      items.length === 1
        ? `${first.description} (${due.label}) — ${formatCurrency(getRemainingAmount(first))}`
        : `Você tem ${items.length} contas em alerta. Ex: ${first.description} (${due.label}).`

    new Notification('SWR Finanças — Alerta de Vencimento', {
      body,
      icon: './favicon.svg',
    })
  }

  async function handleToggleWebAlerts() {
    if (typeof Notification === 'undefined') {
      showToast('Seu navegador não suporta notificações Web.')
      return
    }

    if (webAlertsEnabled && Notification.permission === 'granted') {
      setWebAlertsEnabled(false)
      showToast('Alertas Web desativados.')
      return
    }

    const permission = await Notification.requestPermission()
    setNotificationPermission(permission)

    if (permission === 'granted') {
      setWebAlertsEnabled(true)
      showToast('Alertas Web ativados!')
      if (alertTransactions.length > 0) {
        sendWebNotification(alertTransactions)
      }
    } else {
      setWebAlertsEnabled(false)
      showToast('Permissão de notificação negada no navegador.')
    }
  }

  const previousMonthKey = shiftMonthKey(monthKey, -1)
  const previousFixedTransactions = useMemo(
    () => transactions.filter((t) => t.date.startsWith(previousMonthKey) && t.isFixed),
    [transactions, previousMonthKey],
  )

  const {
    totalIncome,
    totalExpense,
    paidExpense,
    pendingExpense,
    pendingCount,
    expenseCount,
    paidExpenseCount,
  } = useMemo(() => {
    let income = 0
    let expense = 0
    let paid = 0
    let pending = 0
    let pCount = 0
    let expCount = 0
    let paidExpCount = 0

    for (const t of monthTransactions) {
      if (t.type === 'income') {
        income += t.amount
      } else {
        expCount += 1
        expense += t.amount
        if (t.status === 'paid') {
          paid += t.amount
          paidExpCount += 1
        } else {
          const alreadyPaid = t.paidAmount ?? 0
          paid += alreadyPaid
          pending += getRemainingAmount(t)
          pCount += 1
        }
      }
    }

    return {
      totalIncome: income,
      totalExpense: expense,
      paidExpense: paid,
      pendingExpense: pending,
      pendingCount: pCount,
      expenseCount: expCount,
      paidExpenseCount: paidExpCount,
    }
  }, [monthTransactions])

  function buildFixedRecurrences(
    source: Omit<Transaction, 'id' | 'createdAt'>,
    existing: Transaction[],
    monthsAhead = 12,
  ): Transaction[] {
    if (!source.isFixed || source.isCreditCard) return []
    const baseMonth = source.budgetMonth || source.date.slice(0, 7)
    const nowIso = new Date().toISOString()

    // Indexa assinaturas já existentes por mês (evita duplicatas)
    const existingKeys = new Set(
      existing.map(
        (t) =>
          `${getTransactionMonthKey(t)}|${t.type}|${t.categoryId}|${t.description.trim().toLowerCase()}`,
      ),
    )

    const generated: Transaction[] = []
    for (let i = 1; i <= monthsAhead; i++) {
      const targetMonth = shiftMonthKey(baseMonth, i)
      const sig = `${targetMonth}|${source.type}|${source.categoryId}|${source.description.trim().toLowerCase()}`
      if (existingKeys.has(sig)) continue
      existingKeys.add(sig)

      generated.push({
        id: crypto.randomUUID(),
        type: source.type,
        amount: source.amount,
        description: source.description,
        categoryId: source.categoryId,
        date: moveDateToMonth(source.date, targetMonth),
        status: 'pending',
        isFixed: true,
        createdAt: nowIso,
      })
    }

    return generated
  }

  function handleSaveTransaction(
    data: Omit<Transaction, 'id' | 'createdAt'>,
    editingId?: string,
  ) {
    let nextTransactions: Transaction[]
    let recurrencesAdded = 0

    if (editingId) {
      const updated = transactions.map((t) => (t.id === editingId ? { ...t, ...data } : t))
      const extra = buildFixedRecurrences(data, updated, 12)
      recurrencesAdded = extra.length
      nextTransactions = [...extra, ...updated]
      setTransactions(nextTransactions)
      showToast(
        recurrencesAdded > 0
          ? `Lançamento atualizado e projetado para +${recurrencesAdded} meses.`
          : 'Lançamento atualizado.',
      )
    } else {
      const newTx: Transaction = {
        ...data,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      }
      const withNew = [newTx, ...transactions]
      const extra = buildFixedRecurrences(data, withNew, 12)
      recurrencesAdded = extra.length
      nextTransactions = [...extra, ...withNew]
      setTransactions(nextTransactions)
      if (data.type === 'expense' && data.goalId) {
        const deductCents = Math.round(data.amount * 100)
        setGoals((prev) =>
          prev.map((g) =>
            g.id === data.goalId
              ? { ...g, savedCents: Math.max(0, g.savedCents - deductCents) }
              : g,
          ),
        )
      }
      showToast(
        recurrencesAdded > 0
          ? `${data.type === 'income' ? 'Ganho' : 'Despesa'} adicionado e repetido nos próximos ${recurrencesAdded} meses!`
          : data.type === 'income'
            ? 'Ganho adicionado.'
            : 'Despesa adicionada.',
      )
    }

    setEditingTransaction(null)
  }

  function handleProjectAllFixedFor12Months() {
    const fixedInCurrentMonth = monthTransactions.filter((t) => t.isFixed && !t.isCreditCard)
    if (fixedInCurrentMonth.length === 0) {
      showToast(`Não há lançamentos fixos em ${formatMonthLabel(monthKey)}.`)
      return
    }

    let working = [...transactions]
    let totalAdded = 0
    for (const fixedTx of fixedInCurrentMonth) {
      const extra = buildFixedRecurrences(fixedTx, working, 12)
      if (extra.length > 0) {
        working = [...extra, ...working]
        totalAdded += extra.length
      }
    }

    if (totalAdded === 0) {
      showToast('Todos os lançamentos fixos já estão projetados para os próximos 12 meses.')
      return
    }

    setTransactions(working)
    showToast(`${totalAdded} lançamentos fixos projetados para os próximos 12 meses!`)
  }

  function handleBatchImport(items: Omit<Transaction, 'id' | 'createdAt'>[]) {
    if (items.length === 0) return
    const nowIso = new Date().toISOString()
    const created: Transaction[] = items.map((item) => ({
      ...item,
      id: crypto.randomUUID(),
      createdAt: nowIso,
    }))
    setTransactions((prev) => [...created, ...prev])
    // Navega automaticamente para o mês do primeiro item importado se for diferente
    const firstMonth = created[0].date.slice(0, 7)
    if (firstMonth && firstMonth !== monthKey) {
      setMonthKey(firstMonth)
    }
    showToast(
      `${created.length} ${created.length === 1 ? 'lançamento importado' : 'lançamentos importados'} com sucesso!`,
    )
  }

  function handleSyncCardTotalToMonthly(
    newTotal: number,
    targetMonthKey: string = monthKey,
    meta?: StatementMeta | null,
  ) {
    const rounded = Math.round(newTotal * 100) / 100
    const dueDate = meta?.dueDate || `${targetMonthKey}-11`
    const cardName = meta?.cardName || 'Banco do Brasil'
    const cardBrand = meta?.cardBrand || 'VISA'

    setTransactions((prev) => {
      const existingCard = prev.find(
        (t) => t.type === 'expense' && t.isCreditCard && t.date.startsWith(targetMonthKey),
      )
      if (existingCard) {
        return prev.map((t) =>
          t.id === existingCard.id
            ? {
                ...t,
                amount: rounded,
                date: meta?.dueDate ? dueDate : t.date,
                description: meta?.cardName ? cardName : t.description,
                cardBrand: meta?.cardBrand ? cardBrand : t.cardBrand,
              }
            : t,
        )
      }
      return [
        {
          id: crypto.randomUUID(),
          type: 'expense',
          amount: rounded,
          description: cardName,
          categoryId: 'exp-cartao',
          date: dueDate,
          status: 'pending',
          isFixed: false,
          isCreditCard: true,
          cardBrand,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]
    })
    showToast(`Fatura fechada atualizada no Painel (${formatCurrency(rounded)}).`)
  }

  function handleImportCardStatement(
    items: Omit<CreditCardItem, 'id' | 'createdAt'>[],
    targetMonthKey: string,
    updatePanelTotal: boolean,
    statementMeta: StatementMeta | null,
  ) {
    if (items.length === 0) return
    const nowIso = new Date().toISOString()
    const created: CreditCardItem[] = items.map((it) => ({
      ...it,
      id: crypto.randomUUID(),
      createdAt: nowIso,
    }))

    // Ao importar uma fatura fechada (PDF/lote), substitui os itens antigos daquele mês para evitar duplicação
    const baseItems =
      statementMeta || created.length >= 5
        ? cardItems.filter((it) => it.monthKey !== targetMonthKey)
        : cardItems
    const nextAllCardItems = [...created, ...baseItems]
    setCardItems(nextAllCardItems)

    if (updatePanelTotal) {
      const monthSum = nextAllCardItems
        .filter((it) => it.monthKey === targetMonthKey)
        .reduce((s, it) => s + it.amount, 0)
      const officialTotal = statementMeta?.invoiceTotal ?? monthSum
      handleSyncCardTotalToMonthly(officialTotal, targetMonthKey, statementMeta)
    }

    setMonthKey(targetMonthKey)
    setActiveView('card_statement')
    showToast(
      `${created.length} ${created.length === 1 ? 'compra adicionada' : 'compras adicionadas'} à fatura de ${formatMonthLabel(targetMonthKey)}!`,
    )
  }

  function handleAddCardItem(item: Omit<CreditCardItem, 'id' | 'createdAt'>) {
    const created: CreditCardItem = {
      ...item,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    }
    setCardItems((prev) => [created, ...prev])
    showToast('Compra adicionada à fatura do cartão.')
  }

  function handleUpdateCardItemCategory(id: string, categoryId: string) {
    setCardItems((prev) => prev.map((it) => (it.id === id ? { ...it, categoryId } : it)))
  }

  function handleDeleteCardItem(id: string) {
    setCardItems((prev) => prev.filter((it) => it.id !== id))
    showToast('Item removido da fatura.')
  }

  function handleClearMonthCardItems() {
    const itemsInMonth = cardItems.filter((it) => it.monthKey === monthKey)
    const cardTxsInMonth = transactions.filter(
      (t) =>
        t.type === 'expense' &&
        t.isCreditCard &&
        (getTransactionMonthKey(t) === monthKey || t.date.startsWith(monthKey)),
    )
    if (itemsInMonth.length === 0 && cardTxsInMonth.length === 0) return

    const parts: string[] = []
    if (itemsInMonth.length > 0) parts.push(`${itemsInMonth.length} compra(s) detalhada(s)`)
    if (cardTxsInMonth.length > 0)
      parts.push(`${cardTxsInMonth.length} lançamento(s) de cartão no Painel`)

    if (
      !window.confirm(
        `Zerar completamente a fatura de ${formatMonthLabel(monthKey)}?\n\nIsso removerá ${parts.join(' e ')} (inclusive pagos ou manuais).`,
      )
    ) {
      return
    }

    const nextCardItems = cardItems.filter((it) => it.monthKey !== monthKey)
    const removeIds = new Set(cardTxsInMonth.map((t) => t.id))
    const nextTransactions = transactions.filter((t) => !removeIds.has(t.id))

    setCardItems(nextCardItems)
    setTransactions(nextTransactions)

    showToast(`Fatura de ${formatMonthLabel(monthKey)} zerada completamente (itens + Painel).`)
  }

  function handlePurgeBeforeDecember2026() {
    const oldTxCount = transactions.filter((t) => t.date < '2026-12-01').length
    const oldCardCount = cardItems.filter((it) => it.monthKey < '2026-12').length
    if (oldTxCount === 0 && oldCardCount === 0) {
      showToast('Não há nenhum lançamento anterior a Dezembro/2026.')
      return
    }
    if (
      !window.confirm(
        `Remover permanentemente ${oldTxCount} lançamentos e ${oldCardCount} itens de fatura anteriores a Dezembro de 2026? (Dezembro/2026 e Janeiro/2027 serão mantidos intactos.)`,
      )
    ) {
      return
    }
    const nextTransactions = transactions.filter((t) => t.date >= '2026-12-01')
    const nextCardItems = cardItems.filter((it) => it.monthKey >= '2026-12')
    setTransactions(nextTransactions)
    setCardItems(nextCardItems)
    if (monthKey < '2026-12') {
      setMonthKey('2026-12')
    }
    showToast('Meses antigos limpos e sincronizados no Supabase!')
  }

  // Resgate: move todas as despesas não-fixas de um mês do Painel para a tela Fatura do Cartão
  function handleMovePanelMonthToStatement(sourcePanelMonth: string, targetInvoiceMonth: string) {
    const misplaced = transactions.filter(
      (t) =>
        t.type === 'expense' &&
        t.date.startsWith(sourcePanelMonth) &&
        (!t.isFixed || t.isCreditCard),
    )
    if (misplaced.length === 0) return

    const nonCardExpenseCats = categories.filter(
      (c) => c.type === 'expense' && c.active && c.id !== 'exp-cartao',
    )
    const nowIso = new Date().toISOString()

    const converted: CreditCardItem[] = misplaced.map((t) => ({
      id: crypto.randomUUID(),
      monthKey: targetInvoiceMonth,
      cardName: 'Banco do Brasil',
      description: t.description,
      amount: t.amount,
      date: t.date,
      categoryId:
        t.categoryId && t.categoryId !== 'exp-cartao'
          ? t.categoryId
          : inferFinanceCategoryId(t.description, 'expense', nonCardExpenseCats),
      createdAt: nowIso,
    }))

    const misplacedIds = new Set(misplaced.map((t) => t.id))
    const nextTransactions = transactions.filter((t) => !misplacedIds.has(t.id))
    const nextCardItems = [...converted, ...cardItems]

    setTransactions(nextTransactions)
    setCardItems(nextCardItems)
    setMonthKey(targetInvoiceMonth)
    setActiveView('card_statement')


    showToast(
      `${converted.length} compras movidas para a Fatura do Cartão de ${formatMonthLabel(targetInvoiceMonth)}!`,
    )
  }

  function handleConfirmPayment(payload: PayConfirmPayload) {
    const target = transactions.find((t) => t.id === payload.transactionId)
    if (!target) return

    const remainingBefore = getRemainingAmount(target)
    const isPartial =
      Boolean(target.isCreditCard) && payload.amountPaidNow < remainingBefore - 0.009

    if (!target.isCreditCard) {
      setTransactions((prev) =>
        prev.map((t) =>
          t.id === target.id
            ? {
                ...t,
                amount: payload.amountPaidNow,
                status: 'paid',
                paidAt: payload.paidAt,
                paidAmount: undefined,
              }
            : t,
        ),
      )
      showToast(
        target.type === 'income'
          ? `Recebimento de ${target.description} confirmado.`
          : `Pagamento de ${target.description} efetivado!`,
      )
      return
    }

    if (!isPartial) {
      setTransactions((prev) =>
        prev.map((t) =>
          t.id === target.id
            ? {
                ...t,
                status: 'paid',
                paidAt: payload.paidAt,
                paidAmount: undefined,
              }
            : t,
        ),
      )
      showToast(`Fatura ${target.description} quitada!`)
      return
    }

    const remainder = Math.max(
      Math.round((remainingBefore - payload.amountPaidNow) * 100) / 100,
      0,
    )
    const mode =
      payload.remainderMode ?? (payload.rolloverRemainder ? 'rollover' : 'keep_open')

    if (mode === 'keep_open') {
      const newPaidAmount =
        Math.round(((target.paidAmount ?? 0) + payload.amountPaidNow) * 100) / 100
      setTransactions((prev) =>
        prev.map((t) =>
          t.id === target.id
            ? {
                ...t,
                paidAmount: newPaidAmount,
                paidAt: payload.paidAt,
              }
            : t,
        ),
      )
      showToast(
        `Pagamento parcial de ${formatCurrency(payload.amountPaidNow)} registrado. Restam ${formatCurrency(remainder)} nesta fatura.`,
      )
      return
    }

    const currentMonth = target.date.slice(0, 7)
    const totalPaidOnCurrent =
      Math.round(((target.paidAmount ?? 0) + payload.amountPaidNow) * 100) / 100
    const originalTotal = target.amount

    if (mode === 'installments') {
      const count = Math.max(2, Math.min(24, Math.round(payload.installmentsCount ?? 3)))
      const perInstallment =
        payload.installmentAmount && payload.installmentAmount > 0
          ? Math.round(payload.installmentAmount * 100) / 100
          : Math.round((remainder / count) * 100) / 100
      const firstMonth = shiftMonthKey(currentMonth, 1)
      const lastMonth = shiftMonthKey(currentMonth, count)
      const pad2 = (n: number) => String(n).padStart(2, '0')
      const originNote = `Fatura original ${formatCurrency(originalTotal)} · Pago ${formatCurrency(totalPaidOnCurrent)} · Restante parcelado em ${count}x de ${formatCurrency(perInstallment)} (${formatMonthLabel(firstMonth)} a ${formatMonthLabel(lastMonth)})`
      const nowIso = new Date().toISOString()

      const generatedCardItems: CreditCardItem[] = []
      setTransactions((prev) => {
        const updated = prev.map((t) =>
          t.id === target.id
            ? {
                ...t,
                amount: totalPaidOnCurrent,
                status: 'paid' as const,
                paidAt: payload.paidAt,
                paidAmount: undefined,
                rolloverNote: originNote,
              }
            : t,
        )

        for (let i = 1; i <= count; i++) {
          const mKey = shiftMonthKey(currentMonth, i)
          const label = `${pad2(i)}/${pad2(count)}`
          const futureNote = `Inclui parcela ${label} (${formatCurrency(perInstallment)}) da fatura de ${formatMonthLabel(currentMonth)}`
          const futureDate = moveDateToMonth(target.date, mKey)

          generatedCardItems.push({
            id: crypto.randomUUID(),
            monthKey: mKey,
            cardName: target.description,
            description: `Parcelamento fatura ${formatMonthLabel(currentMonth)}`,
            amount: perInstallment,
            date: futureDate,
            categoryId: 'exp-outros',
            installment: label,
            createdAt: nowIso,
          })

          const existingIdx = updated.findIndex(
            (t) =>
              t.isCreditCard &&
              t.date.startsWith(mKey) &&
              t.description.toLowerCase() === target.description.toLowerCase(),
          )

          if (existingIdx >= 0) {
            const cur = updated[existingIdx]
            updated[existingIdx] = {
              ...cur,
              amount: Math.round((cur.amount + perInstallment) * 100) / 100,
              rolloverNote: cur.rolloverNote ? `${cur.rolloverNote} · ${futureNote}` : futureNote,
            }
          } else {
            updated.unshift({
              id: crypto.randomUUID(),
              type: 'expense',
              amount: perInstallment,
              description: target.description,
              categoryId: target.categoryId,
              date: futureDate,
              status: 'pending',
              isFixed: false,
              isCreditCard: true,
              cardBrand: target.cardBrand,
              rolloverNote: futureNote,
              createdAt: nowIso,
            })
          }
        }
        return updated
      })

      setCardItems((prev) => [...generatedCardItems, ...prev])
      showToast(
        `Pago ${formatCurrency(payload.amountPaidNow)}. Restante parcelado em ${count}x de ${formatCurrency(perInstallment)} (${formatMonthLabel(firstMonth)} a ${formatMonthLabel(lastMonth)})!`,
      )
      return
    }

    const nextMonth = shiftMonthKey(currentMonth, 1)
    const noteText = `Inclui ${formatCurrency(remainder)} restante da fatura de ${formatMonthLabel(currentMonth)}`
    const originRolloverNote = `Fatura original ${formatCurrency(originalTotal)} · Pago ${formatCurrency(totalPaidOnCurrent)} · Restante de ${formatCurrency(remainder)} transferido para ${formatMonthLabel(nextMonth)}`

    setTransactions((prev) => {
      const nextMonthCard = prev.find(
        (t) =>
          t.isCreditCard &&
          t.date.startsWith(nextMonth) &&
          t.description.toLowerCase() === target.description.toLowerCase(),
      )

      const updated = prev.map((t) => {
        if (t.id === target.id) {
          return {
            ...t,
            amount: totalPaidOnCurrent,
            status: 'paid' as const,
            paidAt: payload.paidAt,
            paidAmount: undefined,
            rolloverNote: originRolloverNote,
          }
        }
        if (nextMonthCard && t.id === nextMonthCard.id) {
          return {
            ...t,
            amount: Math.round((t.amount + remainder) * 100) / 100,
            rolloverNote: t.rolloverNote ? `${t.rolloverNote} · ${noteText}` : noteText,
          }
        }
        return t
      })

      if (!nextMonthCard) {
        updated.unshift({
          id: crypto.randomUUID(),
          type: 'expense',
          amount: remainder,
          description: target.description,
          categoryId: target.categoryId,
          date: moveDateToMonth(target.date, nextMonth),
          status: 'pending',
          isFixed: target.isFixed,
          isCreditCard: true,
          cardBrand: target.cardBrand,
          rolloverNote: noteText,
          createdAt: new Date().toISOString(),
        })
      }

      return updated
    })

    showToast(
      `Pago ${formatCurrency(payload.amountPaidNow)}. Restante de ${formatCurrency(remainder)} lançado na fatura de ${formatMonthLabel(nextMonth)}!`,
    )
  }

  function handleReopenStatus(id: string) {
    setTransactions((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, status: 'pending', paidAt: undefined } : t,
      ),
    )
    showToast('Lançamento marcado como pendente novamente.')
  }

  function handleDeferToNextMonth(id: string) {
    const target = transactions.find((t) => t.id === id)
    if (!target) return
    const currentPanelMonth = getTransactionMonthKey(target)
    const nextMonth = shiftMonthKey(currentPanelMonth, 1)

    const nextTransactions = transactions.map((t) =>
      t.id === id ? { ...t, budgetMonth: nextMonth } : t,
    )
    setTransactions(nextTransactions)

    showToast(
      `"${target.description}" movida para ${formatMonthLabel(nextMonth)} mantendo o vencimento original.`,
    )
  }

  function handleRestoreAssistantSnapshot(snapshot: AssistantUndoSnapshot) {
    setTransactions(snapshot.transactions)
    setCardItems(snapshot.cardItems)
    showToast('Alteração da IA desfeita e sincronizada!')
  }

  function handleExecuteAssistantActions(actions: AssistantAction[]): {
    summary: string
    snapshot: AssistantUndoSnapshot
  } {
    const snapshot: AssistantUndoSnapshot = {
      transactions: [...transactions],
      cardItems: [...cardItems],
    }

    let nextTransactions = [...transactions]
    let nextCardItems = [...cardItems]
    const notes: string[] = []
    let mutatedData = false
    const todayStr = new Date().toISOString().slice(0, 10)

    for (const action of actions) {
      if (action.type === 'delete_transactions') {
        const idSet = new Set(action.ids)
        const removed = nextTransactions.filter((t) => idSet.has(t.id))
        if (removed.length > 0) {
          nextTransactions = nextTransactions.filter((t) => !idSet.has(t.id))
          mutatedData = true
          notes.push(`${removed.length} lançamento(s) excluído(s)`)
        }
      } else if (action.type === 'update_transactions') {
        const idSet = new Set(action.ids)
        let count = 0
        nextTransactions = nextTransactions.map((t) => {
          if (!idSet.has(t.id)) return t
          count++
          const updated: Transaction = { ...t }
          if (action.patch.description !== undefined) updated.description = action.patch.description
          if (action.patch.amount !== undefined) updated.amount = action.patch.amount
          if (action.patch.categoryId !== undefined) updated.categoryId = action.patch.categoryId
          if (action.patch.date !== undefined) updated.date = action.patch.date
          if (action.patch.budgetMonth !== undefined) {
            updated.budgetMonth = action.patch.budgetMonth || undefined
          }
          if (action.patch.status !== undefined) {
            updated.status = action.patch.status
            updated.paidAt = action.patch.status === 'paid' ? todayStr : undefined
          }
          if (action.patch.isFixed !== undefined) updated.isFixed = action.patch.isFixed
          return updated
        })
        if (count > 0) {
          mutatedData = true
          notes.push(`${count} lançamento(s) atualizado(s)`)
        }
      } else if (action.type === 'add_transactions') {
        const nowIso = new Date().toISOString()
        let addedCount = 0
        for (const item of action.items) {
          const baseTx: Transaction = {
            id: crypto.randomUUID(),
            type: item.type,
            amount: item.amount,
            description: item.description,
            categoryId: item.categoryId,
            date: item.date,
            budgetMonth: item.budgetMonth,
            status: item.status ?? 'pending',
            paidAt: item.status === 'paid' ? todayStr : undefined,
            isFixed: Boolean(item.isFixed),
            isCreditCard: Boolean(item.isCreditCard),
            createdAt: nowIso,
          }
          nextTransactions = [baseTx, ...nextTransactions]
          addedCount++

          const months = action.repeatMonths ?? (baseTx.isFixed && !baseTx.isCreditCard ? 12 : 0)
          if (months > 0 && !baseTx.isCreditCard) {
            const recurrences = buildFixedRecurrences(
              { ...baseTx, isFixed: true },
              nextTransactions,
              months,
            )
            if (recurrences.length > 0) {
              nextTransactions = [...recurrences, ...nextTransactions]
              addedCount += recurrences.length
            }
          }
        }
        if (addedCount > 0) {
          mutatedData = true
          notes.push(`${addedCount} lançamento(s) adicionado(s)`)
        }
      } else if (action.type === 'delete_card_items') {
        const idSet = new Set(action.ids)
        const before = nextCardItems.length
        nextCardItems = nextCardItems.filter((c) => !idSet.has(c.id))
        const removedCount = before - nextCardItems.length
        if (removedCount > 0) {
          mutatedData = true
          notes.push(`${removedCount} item(ns) da fatura excluído(s)`)
        }
      } else if (action.type === 'navigate_month') {
        setMonthKey(action.monthKey)
        setSelectedCategoryId(null)
        if (action.view) setActiveView(action.view)
        notes.push(`Aberto ${formatMonthLabel(action.monthKey)}`)
      }
    }

    if (mutatedData) {
      setTransactions(nextTransactions)
      setCardItems(nextCardItems)
    }

    const summary = notes.length > 0 ? `${notes.join(' · ')}.` : 'Ação concluída.'
    showToast(summary)
    return { summary, snapshot }
  }

  function handleDeleteTransaction(id: string) {
    const target = transactions.find((t) => t.id === id)
    if (!target) return
    if (!window.confirm(`Excluir "${target.description}"?`)) return

    const nextTransactions = transactions.filter((t) => t.id !== id)
    setTransactions(nextTransactions)

    // Se excluiu uma fatura de cartão e não sobrou outra naquele mês, limpa também os itens detalhados órfãos
    let nextCardItems = cardItems
    if (target.isCreditCard) {
      const targetMonth = target.date.slice(0, 7)
      const hasOtherCardInMonth = nextTransactions.some(
        (t) => t.isCreditCard && t.date.startsWith(targetMonth),
      )
      if (!hasOtherCardInMonth) {
        nextCardItems = cardItems.filter((it) => it.monthKey !== targetMonth)
        setCardItems(nextCardItems)
      }
    }

    showToast('Lançamento excluído.')
  }

  function handleCopyFixedFromPreviousMonth() {
    if (previousFixedTransactions.length === 0) {
      showToast('Não há lançamentos fixos no mês anterior.')
      return
    }

    const existingSignatures = new Set(
      monthTransactions.map(
        (t) => `${t.type}|${t.categoryId}|${t.description.toLowerCase()}`,
      ),
    )

    const toCreate: Transaction[] = []
    for (const item of previousFixedTransactions) {
      // Não copia fatura de cartão com valor antigo para meses futuros (ela entra quando a fatura fechar)
      if (item.isCreditCard) continue
      const sig = `${item.type}|${item.categoryId}|${item.description.toLowerCase()}`
      if (existingSignatures.has(sig)) continue

      toCreate.push({
        ...item,
        id: crypto.randomUUID(),
        date: moveDateToMonth(item.date, monthKey),
        status: 'pending',
        paidAt: undefined,
        paidAmount: undefined,
        rolloverNote: undefined,
        createdAt: new Date().toISOString(),
      })
    }

    if (toCreate.length === 0) {
      showToast('Os lançamentos fixos do mês anterior já estão neste mês.')
      return
    }

    setTransactions((prev) => [...toCreate, ...prev])
    showToast(
      `${toCreate.length} ${toCreate.length === 1 ? 'lançamento fixo copiado' : 'lançamentos fixos copiados'} como pendente.`,
    )
  }

  function handleAddCategory(name: string, type: TransactionType, color: string) {
    const newCat: Category = {
      id: `custom-${crypto.randomUUID().slice(0, 8)}`,
      name,
      type,
      color,
      icon: type === 'income' ? 'wallet' : 'tag',
      active: true,
    }
    setCategories((prev) => [...prev, newCat])
    showToast(`Categoria "${name}" criada.`)
  }

  function handleToggleCategory(id: string) {
    setCategories((prev) =>
      prev.map((c) => (c.id === id ? { ...c, active: !c.active } : c)),
    )
  }

  function handleImportBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const data = parseBackupJson(String(reader.result ?? ''))
        if (
          !window.confirm(
            `Restaurar backup com ${data.transactions.length} lançamentos? Isso substituirá os dados atuais.`,
          )
        ) {
          return
        }
        setCategories(data.categories)
        setTransactions(data.transactions)
        if (Array.isArray(data.cardItems)) {
          setCardItems(data.cardItems)
        }
        showToast('Backup restaurado com sucesso.')
      } catch {
        showToast('Não foi possível ler o arquivo de backup.')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  if (authChecking) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#070c18] text-slate-300">
        <div className="flex flex-col items-center gap-3">
          <SwrLogo />
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-teal-400" />
            Verificando credenciais no Supabase...
          </div>
        </div>
      </div>
    )
  }

  if (!isAuthorized) {
    return (
      <>
      <AuthGateScreen
        session={authSession}
        onAuthenticated={(newSession) => {
          initialCloudPullDoneRef.current = false
          setAuthSession(newSession)
        }}
        onSignedOut={() => {
          initialCloudPullDoneRef.current = false
          setAuthSession(null)
        }}
      />
      <InstallHint appName="SWR Finanças" url={FIN_URL} accent={PWA_ACCENT} storageKey="swr_financas_install_hint_v1" />
      <PwaStatusBanners accent={PWA_ACCENT} />
      </>
    )
  }

  const rawName = authSession?.profile?.fullName?.trim()
  const emailPrefix = authSession?.email?.split('@')[0] ?? 'Usuário'
  const firstName = rawName
    ? rawName.split(/\s+/)[0]
    : emailPrefix.charAt(0).toUpperCase() + emailPrefix.slice(1)
  const userInitial = firstName.charAt(0).toUpperCase()
  const commitmentPercent =
    totalIncome > 0 ? Math.round((totalExpense / totalIncome) * 100) : 0

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-3">
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="flex items-center justify-between px-1">
          <SwrLogo />
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
            aria-label="Fechar menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 1. Principal (sempre visível e compacto) */}
        <div>
          <p className="mb-1 px-2.5 text-[10px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500">
            Principal
          </p>
          <nav className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setActiveView('dashboard')
                setFilter('all')
                setSelectedCategoryId(null)
                setIsMobileMenuOpen(false)
              }}
              className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition ${
                activeView === 'dashboard'
                  ? 'bg-blue-500/12 font-semibold text-blue-600 ring-1 ring-blue-500/20 dark:bg-blue-500/15 dark:text-blue-400'
                  : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white'
              }`}
            >
              <LayoutDashboard className="h-4 w-4" />
              Painel
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveView('card_statement')
                setIsMobileMenuOpen(false)
              }}
              className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-[13px] transition ${
                activeView === 'card_statement'
                  ? 'bg-blue-500/12 font-semibold text-blue-600 ring-1 ring-blue-500/20 dark:bg-blue-500/15 dark:text-blue-400'
                  : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <CreditCard className="h-4 w-4 text-sky-500" />
                Fatura do Cartão
              </span>
              {monthCardItems.length > 0 && (
                <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {monthCardItems.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveView('budgets')
                setIsMobileMenuOpen(false)
              }}
              className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition ${
                activeView === 'budgets'
                  ? 'bg-blue-500/12 font-semibold text-blue-600 ring-1 ring-blue-500/20 dark:bg-blue-500/15 dark:text-blue-400'
                  : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white'
              }`}
            >
              <PiggyBank className="h-4 w-4 text-emerald-500" />
              Orçamentos
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveView('calendar')
                setIsMobileMenuOpen(false)
              }}
              className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition ${
                activeView === 'calendar'
                  ? 'bg-blue-500/12 font-semibold text-blue-600 ring-1 ring-blue-500/20 dark:bg-blue-500/15 dark:text-blue-400'
                  : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white'
              }`}
            >
              <CalendarDays className="h-4 w-4 text-amber-500" />
              Calendário
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveView('hidden_expenses')
                setIsMobileMenuOpen(false)
              }}
              className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition ${
                activeView === 'hidden_expenses'
                  ? 'bg-blue-500/12 font-semibold text-blue-600 ring-1 ring-blue-500/20 dark:bg-blue-500/15 dark:text-blue-400'
                  : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white'
              }`}
            >
              <EyeOff className="h-4 w-4 text-violet-500" />
              Gastos Ocultos
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveView('debts')
                setIsMobileMenuOpen(false)
              }}
              className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition ${
                activeView === 'debts'
                  ? 'bg-blue-500/12 font-semibold text-blue-600 ring-1 ring-blue-500/20 dark:bg-blue-500/15 dark:text-blue-400'
                  : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white'
              }`}
            >
              <Landmark className="h-4 w-4 text-rose-500" />
              Quitação de Dívidas
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveView('goals')
                setIsMobileMenuOpen(false)
              }}
              className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition ${
                activeView === 'goals'
                  ? 'bg-blue-500/12 font-semibold text-blue-600 ring-1 ring-blue-500/20 dark:bg-blue-500/15 dark:text-blue-400'
                  : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white'
              }`}
            >
              <Target className="h-4 w-4 text-teal-500" />
              Metas & Reserva
            </button>

            <button
              type="button"
              onClick={() => {
                setIsAlertsDrawerOpen(true)
                setIsMobileMenuOpen(false)
              }}
              className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-[13px] font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
            >
              <span className="flex items-center gap-2.5">
                <Bell className="h-4 w-4 text-amber-500" />
                Alertas
              </span>
              {alertTransactions.length > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                  {alertTransactions.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setIsAssistantOpen(true)
                setIsMobileMenuOpen(false)
              }}
              className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-[13px] font-medium text-indigo-700 transition hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-500/15"
            >
              <span className="flex items-center gap-2.5">
                <Sparkles className="h-4 w-4 text-indigo-500" />
                Assistente IA
              </span>
              <span className="rounded-full bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-600 dark:text-indigo-300">
                Voz
              </span>
            </button>
          </nav>
        </div>

        {/* Submenus recolhíveis (começam fechados para eliminar poluição e rolagem) */}
        <div className="space-y-1 border-t border-slate-200/70 pt-2 dark:border-slate-800/70">
          {/* 2. Dados & Importação */}
          <div>
            <button
              type="button"
              onClick={() => toggleSidebarSection('dados')}
              className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
            >
              <span className="flex items-center gap-2">
                <FileUp className="h-3.5 w-3.5 text-indigo-400" />
                Dados & Importação
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  openSidebarSection === 'dados' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {openSidebarSection === 'dados' && (
              <div className="mt-0.5 ml-3 space-y-0.5 border-l border-slate-200 pl-2 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setImportDefaultDest('credit_card')
                    setIsImportModalOpen(true)
                    setIsMobileMenuOpen(false)
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
                >
                  <FileUp className="h-3.5 w-3.5 text-indigo-400" />
                  Importar Extrato / PDF
                </button>

                <button
                  type="button"
                  onClick={() => {
                    handleProjectAllFixedFor12Months()
                    setIsMobileMenuOpen(false)
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-teal-700 transition hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-500/10"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Projetar fixos (12 meses)
                </button>

                {previousFixedTransactions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      handleCopyFixedFromPreviousMonth()
                      setIsMobileMenuOpen(false)
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-teal-700 transition hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-500/10"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copiar fixos do mês anterior
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsBackupMenuOpen((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
                >
                  <span className="flex items-center gap-2">
                    <Database className="h-3.5 w-3.5 text-slate-400" />
                    Exportar & Backup
                  </span>
                  <ChevronDown
                    className={`h-3 w-3 text-slate-400 transition-transform ${
                      isBackupMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isBackupMenuOpen && (
                  <div className="ml-3 space-y-0.5 border-l border-slate-200 pl-2 dark:border-slate-800">
                    <button
                      type="button"
                      disabled={monthTransactions.length === 0}
                      onClick={() => exportMonthCsv(monthKey, monthTransactions, categories)}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
                    >
                      <Download className="h-3 w-3" />
                      Exportar CSV do mês
                    </button>
                    <button
                      type="button"
                      onClick={() => exportBackupJson(categories, transactions, cardItems)}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
                    >
                      <Download className="h-3 w-3" />
                      Baixar backup JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
                    >
                      <Upload className="h-3 w-3" />
                      Restaurar backup
                    </button>
                    <button
                      type="button"
                      onClick={handlePurgeBeforeDecember2026}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-[11px] font-medium text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                      Limpar meses &lt; Dez/2026
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. Sistema */}
          <div>
            <button
              type="button"
              onClick={() => toggleSidebarSection('sistema')}
              className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
            >
              <span className="flex items-center gap-2">
                <Settings className="h-3.5 w-3.5 text-slate-400" />
                Sistema
                {pendingUsersCount > 0 && (
                  <span className="rounded-full bg-amber-500 px-1.5 text-[10px] font-bold normal-case tracking-normal text-white">
                    {pendingUsersCount}
                  </span>
                )}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  openSidebarSection === 'sistema' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {openSidebarSection === 'sistema' && (
              <div className="mt-0.5 ml-3 space-y-0.5 border-l border-slate-200 pl-2 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setIsCatModalOpen(true)
                    setIsMobileMenuOpen(false)
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
                >
                  <FolderCog className="h-3.5 w-3.5" />
                  Categorias
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsSettingsOpen(true)
                    setIsMobileMenuOpen(false)
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
                >
                  <span className="flex items-center gap-2">
                    <Settings className="h-3.5 w-3.5 text-indigo-400" />
                    Configurações (IA)
                  </span>
                  <span
                    className={`h-2 w-2 rounded-full ${
                      hasGeminiKey ? 'bg-emerald-500' : 'bg-amber-400'
                    }`}
                  />
                </button>

                {authSession?.profile?.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsAdminModalOpen(true)
                      setIsMobileMenuOpen(false)
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
                  >
                    <Shield className="h-3.5 w-3.5 text-teal-500" />
                    Usuários (Admin)
                    {pendingUsersCount > 0 && (
                      <span className="ml-auto rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-white">
                        {pendingUsersCount}
                      </span>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setIsInstallOpen(true)
              setIsMobileMenuOpen(false)
            }}
            className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
          >
            <SquarePlus className="h-3.5 w-3.5 text-blue-500" />
            Instalar na tela de início
          </button>

          {/* 4. Ecossistema SWR */}
          <div>
            <button
              type="button"
              onClick={() => toggleSidebarSection('ecossistema')}
              className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
            >
              <span className="flex items-center gap-2">
                <ExternalLink className="h-3.5 w-3.5 text-emerald-500" />
                Ecossistema SWR
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  openSidebarSection === 'ecossistema' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {openSidebarSection === 'ecossistema' && (
              <div className="mt-1 ml-3 space-y-1 border-l border-slate-200 pl-2 dark:border-slate-800">
                <a
                  href="https://compras.swrdev.com.br/"
                  className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-emerald-400 hover:text-emerald-600 dark:border-slate-800 dark:bg-[#0d1424] dark:text-slate-300 dark:hover:border-emerald-500/40 dark:hover:text-emerald-400"
                >
                  <span className="flex items-center gap-2">
                    <ShoppingCart className="h-3.5 w-3.5 text-emerald-500" />
                    SWR Compras
                  </span>
                  <ExternalLink className="h-3 w-3 opacity-60" />
                </a>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Rodapé da sidebar: Resumo rápido compacto + Perfil */}
      <div className="space-y-2 pt-2.5">
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800/80 dark:bg-[#0d1424]">
          <div className="space-y-1 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">Despesas pagas</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {paidExpenseCount}/{expenseCount}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">Comprometimento</span>
              <span
                className={`font-bold ${
                  commitmentPercent > 100
                    ? 'text-rose-500'
                    : commitmentPercent >= 85
                      ? 'text-amber-400'
                      : 'text-blue-500 dark:text-blue-400'
                }`}
              >
                {commitmentPercent}%
              </span>
            </div>
          </div>
        </div>

        {/* Cartão de perfil do usuário logado */}
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-2.5 dark:border-slate-800/80 dark:bg-[#0d1424]">
          <button
            type="button"
            onClick={() => {
              setIsProfileModalOpen(true)
              setIsMobileMenuOpen(false)
            }}
            title="Editar perfil e foto"
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1 text-left transition hover:bg-slate-100 dark:hover:bg-slate-800/60"
          >
            {avatarDataUrl ? (
              <img
                src={avatarDataUrl}
                alt={firstName}
                className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-teal-500/40"
              />
            ) : (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-blue-700 text-xs font-bold text-white">
                {userInitial}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                {firstName}
              </p>
              <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                {authSession?.profile?.role === 'admin' ? 'Administrador' : 'Membro'}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            title={`Sair (${authSession?.email})`}
            aria-label="Sair"
            className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-dvh bg-slate-100 text-slate-900 transition-colors dark:bg-[#070c18] dark:text-slate-100">
      {/* Sidebar Desktop fixa */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 border-r border-slate-200 bg-white dark:border-slate-800/80 dark:bg-[#0a101f] lg:block">
        {sidebarContent}
      </aside>

      {/* Drawer Mobile */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-slate-950/70 backdrop-blur-xs lg:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        >
          <aside
            className="h-full w-72 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0a101f]"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Área principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barra mobile compacta */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0a101f]/95 lg:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              className="relative hidden rounded-xl border border-slate-200 p-2 text-slate-600 dark:border-slate-800 dark:text-slate-300"
              aria-label="Abrir menu"
            >
              <Menu className="h-5 w-5" />
              {pendingUsersCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">
                  {pendingUsersCount}
                </span>
              )}
            </button>
            <SwrLogo />
          </div>

          <button
            type="button"
            onClick={() => setIsProfileModalOpen(true)}
            className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 py-1 pl-1 pr-2.5 dark:border-slate-800 dark:bg-slate-900"
          >
            {avatarDataUrl ? (
              <img
                src={avatarDataUrl}
                alt={firstName}
                className="h-6 w-6 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-blue-700 text-[10px] font-bold text-white">
                {userInitial}
              </span>
            )}
            <span className="text-xs font-semibold text-slate-800 dark:text-white">
              {firstName}
            </span>
          </button>
        </header>

        <main className="w-full flex-1 space-y-4 px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-3 sm:space-y-5 sm:px-6 sm:pt-5 lg:px-8 lg:pb-5 2xl:px-10">
          {/* Hero Header Card (inspirado no layout moderno) */}
          <section className="hero-card rounded-2xl border border-slate-200 bg-gradient-to-r from-white via-slate-50 to-blue-50/60 p-5 shadow-xs dark:border-slate-800/80 dark:bg-gradient-to-r dark:from-[#0f172a] dark:via-[#0d1629] dark:to-[#111c36] sm:p-6">
            <div className="flex flex-col gap-3 md:gap-5 xl:flex-row xl:items-center xl:justify-between">
              <div className="space-y-3">
                <div className="hidden md:block">
                  <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                    {activeView === 'card_statement' ? 'Fatura do Cartão' : activeView === 'budgets' ? 'Orçamentos' : activeView === 'calendar' ? 'Calendário de vencimentos' : activeView === 'hidden_expenses' ? 'Gastos Ocultos' : activeView === 'debts' ? 'Quitação de Dívidas' : activeView === 'goals' ? 'Metas & Reserva de Emergência' : 'Painel financeiro'}
                  </h1>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
                    Olá, <strong className="text-slate-700 dark:text-slate-200">{firstName}</strong> ·{' '}
                    {activeView === 'card_statement'
                      ? `${monthCardItems.length} ${monthCardItems.length === 1 ? 'compra detalhada' : 'compras detalhadas'} em ${formatMonthLabel(monthKey)}`
                      : `${monthTransactions.length} ${monthTransactions.length === 1 ? 'lançamento' : 'lançamentos'} em ${formatMonthLabel(monthKey)}`}
                  </p>
                </div>

                {/* Pills de status (no celular: uma linha que desliza) */}
                <div className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 [scrollbar-width:none] md:flex-wrap md:overflow-visible [&>*]:shrink-0 [&>*]:whitespace-nowrap">
                  <button
                    type="button"
                    onClick={handleManualSync}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                      syncStatus === 'error'
                        ? 'bg-rose-500/15 text-rose-600 ring-1 ring-rose-500/30 dark:text-rose-300'
                        : 'bg-emerald-500/12 text-emerald-700 ring-1 ring-emerald-500/25 hover:bg-emerald-500/20 dark:text-emerald-300'
                    }`}
                  >
                    {syncStatus === 'syncing' ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : syncStatus === 'error' ? (
                      <CloudOff className="h-3 w-3" />
                    ) : (
                      <Cloud className="h-3 w-3" />
                    )}
                    {syncStatus === 'syncing'
                      ? 'Nuvem: salvando...'
                      : syncStatus === 'error'
                        ? 'Nuvem: pendente'
                        : 'Nuvem: sincronizada'}
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleWebAlerts}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                      webAlertsEnabled && notificationPermission === 'granted'
                        ? 'bg-blue-500/12 text-blue-700 ring-1 ring-blue-500/25 hover:bg-blue-500/20 dark:text-blue-300'
                        : 'bg-slate-200/70 text-slate-700 hover:bg-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {webAlertsEnabled && notificationPermission === 'granted' ? (
                      <BellRing className="h-3 w-3" />
                    ) : (
                      <Bell className="h-3 w-3" />
                    )}
                    {webAlertsEnabled && notificationPermission === 'granted'
                      ? 'Alertas Web: ativos'
                      : 'Alertas Web: inativos'}
                  </button>

                  {alertTransactions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setIsAlertsDrawerOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-500/30 transition hover:bg-amber-500/25 dark:text-amber-300"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                      {alertTransactions.length}{' '}
                      {alertTransactions.length === 1
                        ? 'vencimento em alerta'
                        : 'vencimentos em alerta'}
                    </button>
                  )}
                </div>
              </div>

              {/* Controles à direita do Hero */}
              <div className="flex flex-wrap items-center gap-2.5">
                {/* Seletor de mês */}
                <div className="flex flex-1 items-center justify-between gap-1 rounded-xl border border-slate-200 bg-white/90 p-1 dark:border-slate-700/80 dark:bg-[#090f1d] md:flex-none md:justify-start">
                  <button
                    type="button"
                    onClick={() => {
                      setMonthKey((m) => shiftMonthKey(m, -1))
                      setSelectedCategoryId(null)
                    }}
                    className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                    aria-label="Mês anterior"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMonthKey(getCurrentMonthKey())
                      setSelectedCategoryId(null)
                    }}
                    className="min-w-[148px] rounded-lg px-3 py-1 text-center text-sm font-semibold text-slate-800 hover:bg-slate-100 dark:text-white dark:hover:bg-slate-800"
                    title="Voltar para o mês atual"
                  >
                    {formatMonthLabel(monthKey)}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMonthKey((m) => shiftMonthKey(m, 1))
                      setSelectedCategoryId(null)
                    }}
                    className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                    aria-label="Próximo mês"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                {/* Toggle Tema */}
                <button
                  type="button"
                  onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                  title={theme === 'dark' ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
                  className="rounded-xl border border-slate-200 bg-white/90 p-2.5 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700/80 dark:bg-[#090f1d] dark:text-slate-300 dark:hover:bg-slate-800"
                  aria-label="Alternar tema"
                >
                  {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>

                {/* Botão principal contextual (único lugar de ação) */}
                {activeView === 'card_statement' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setImportDefaultDest('credit_card')
                      setIsImportModalOpen(true)
                    }}
                    className="hidden items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/25 transition hover:bg-blue-500 md:inline-flex"
                  >
                    <FileUp className="h-4 w-4" />
                    Importar fatura (PDF)
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTransaction(null)
                      setIsTxModalOpen(true)
                    }}
                    className="hidden items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/25 transition hover:bg-blue-500 md:inline-flex"
                  >
                    <Sparkles className="h-4 w-4" />
                    Novo lançamento
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Aviso de erro de nuvem se houver */}
          {syncError && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200">
              <span>{syncError}</span>
              <button
                type="button"
                onClick={handleManualSync}
                className="rounded-lg bg-rose-600 px-3 py-1 font-semibold text-white hover:bg-rose-700"
              >
                Tentar novamente
              </button>
            </div>
          )}

          {activeView === 'budgets' ? (
            <BudgetsView
              monthTransactions={monthTransactions}
              categories={categories}
              monthCardItems={monthCardItems}
              monthLabel={formatMonthLabel(monthKey)}
              onSetBudget={(id, value) => {
                setCategories((prev) => setCategoryBudget(prev, id, value))
                showToast(value && value > 0 ? 'Limite salvo.' : 'Limite removido.')
              }}
            />
          ) : activeView === 'calendar' ? (
            <CalendarView
              transactions={transactions}
              categories={categories}
              monthKey={monthKey}
              onPay={(tx) => setPayingTransaction(tx)}
            />
          ) : activeView === 'hidden_expenses' ? (
            <HiddenExpensesView
              monthKey={monthKey}
              transactions={transactions}
              cardItems={cardItems}
              categories={categories}
            />
          ) : activeView === 'debts' ? (
            <DebtsView
              monthKey={monthKey}
              debts={debts}
              onSaveDebt={handleSaveDebt}
              onDeleteDebt={handleDeleteDebt}
            />
          ) : activeView === 'goals' ? (
            <GoalsView
              monthKey={monthKey}
              transactions={transactions}
              debts={debts}
              goals={goals}
              onSaveGoal={handleSaveGoal}
              onDeleteGoal={handleDeleteGoal}
              onAdjustGoalSaved={handleAdjustGoalSaved}
            />
          ) : activeView === 'card_statement' ? (
            <CreditCardStatementView
              monthKey={monthKey}
              categories={categories}
              cardTransaction={
                [...creditCardsInMonth].sort((a, b) => b.amount - a.amount)[0] ?? null
              }
              items={monthCardItems}
              otherMonthsWithCardItems={otherMonthsWithCardItems}
              showAddForm={showCardAddForm}
              onToggleAddForm={() => setShowCardAddForm((v) => !v)}
              onCloseAddForm={() => setShowCardAddForm(false)}
              onOpenImportPdf={() => {
                setImportDefaultDest('credit_card')
                setIsImportModalOpen(true)
              }}
              onPayCard={(tx) => setPayingTransaction(tx)}
              onSelectMonth={(mk) => setMonthKey(mk)}
              onAddCardItem={handleAddCardItem}
              onUpdateCardItemCategory={handleUpdateCardItemCategory}
              onDeleteCardItem={handleDeleteCardItem}
              onClearMonthCardItems={handleClearMonthCardItems}
              onSyncTotalToMonthly={(total) => handleSyncCardTotalToMonthly(total, monthKey)}
            />
          ) : (
            <>
              {/* 4 KPI Cards */}
              <SummaryCards
                totalIncome={totalIncome}
                totalExpense={totalExpense}
                paidExpense={paidExpense}
                pendingExpense={pendingExpense}
                pendingCount={pendingCount}
              />

              {/* Aviso de resgate caso compras da fatura tenham sido importadas para o Painel */}
              {creditCardsInMonth.length > 2 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-500/35 bg-blue-500/12 px-5 py-4 text-xs text-blue-900 dark:text-blue-200">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {creditCardsInMonth.length} compras de cartão foram lançadas no Painel de{' '}
                      {formatMonthLabel(monthKey)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-blue-300/80">
                      Mova todas de uma vez para a tela separada <strong>Fatura do Cartão</strong>{' '}
                      para manter o Painel limpo e sem duplicar gastos.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleMovePanelMonthToStatement(monthKey, shiftMonthKey(monthKey, 1))}
                      className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500"
                    >
                      Mover para Fatura de {formatMonthLabel(shiftMonthKey(monthKey, 1))}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMovePanelMonthToStatement(monthKey, monthKey)}
                      className="rounded-xl border border-blue-400/40 bg-white/80 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-white dark:bg-slate-900 dark:text-blue-300 dark:hover:bg-slate-800"
                    >
                      Mover para Fatura de {formatMonthLabel(monthKey)}
                    </button>
                  </div>
                </div>
              )}

              {/* Destaque do Cartão de Crédito */}
              <CreditCardSpotlight
                creditCards={creditCardsInMonth.slice(0, 3)}
                detailedItemCount={monthCardItems.length}
                onPayCard={(card) => setPayingTransaction(card)}
                onOpenStatement={() => setActiveView('card_statement')}
              />

              {/* Grade principal: Lançamentos + Gráfico por categoria */}
              <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
                <div className="lg:col-span-7 xl:col-span-8">
                  <TransactionList
                    transactions={monthTransactions}
                    categories={categories}
                    filter={filter}
                    onFilterChange={setFilter}
                    selectedCategoryId={selectedCategoryId}
                    onClearCategoryFilter={() => setSelectedCategoryId(null)}
                    onPayClick={(tx) => setPayingTransaction(tx)}
                    onDeferToNextMonth={handleDeferToNextMonth}
                    onReopenStatus={handleReopenStatus}
                    onEdit={(tx) => {
                      setEditingTransaction(tx)
                      setIsTxModalOpen(true)
                    }}
                    onDelete={handleDeleteTransaction}
                  />
                </div>

                <div className="space-y-5 lg:sticky lg:top-6 lg:col-span-5 xl:col-span-4">
                  <BudgetMiniCard
                    monthTransactions={monthTransactions}
                    categories={categories}
                    monthCardItems={monthCardItems}
                    onOpen={() => {
                      setActiveView('budgets')
                      window.scrollTo({ top: 0 })
                    }}
                  />
                  <MonthReportCard
                    monthKey={monthKey}
                    transactions={transactions}
                    cardItems={cardItems}
                    categories={categories}
                  />
                  <CategoryBreakdown
                    transactions={monthTransactions}
                    categories={categories}
                    selectedCategoryId={selectedCategoryId}
                    onSelectCategory={setSelectedCategoryId}
                  />
                </div>
              </div>
            </>
          )}
        </main>

        {/* Barra inferior (celular e tablet) */}
        <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md dark:border-slate-800 dark:bg-[#0a101f]/95 lg:hidden">
          <div className="mx-auto grid max-w-xl grid-cols-5">
            {[
              {
                key: 'dashboard',
                label: 'Painel',
                icon: LayoutDashboard,
                active: activeView === 'dashboard',
                badge: 0,
                onClick: () => {
                  setActiveView('dashboard')
                  window.scrollTo({ top: 0 })
                },
              },
              {
                key: 'card',
                label: 'Fatura',
                icon: CreditCard,
                active: activeView === 'card_statement',
                badge: 0,
                onClick: () => {
                  setActiveView('card_statement')
                  window.scrollTo({ top: 0 })
                },
              },
              {
                key: 'alerts',
                label: 'Alertas',
                icon: Bell,
                active: false,
                badge: alertTransactions.length,
                onClick: () => setIsAlertsDrawerOpen(true),
              },
              {
                key: 'ai',
                label: 'Assistente',
                icon: Sparkles,
                active: false,
                badge: 0,
                onClick: () => setIsAssistantOpen(true),
              },
              {
                key: 'more',
                label: 'Mais',
                icon: Menu,
                active: false,
                badge: pendingUsersCount,
                onClick: () => setIsMobileMenuOpen(true),
              },
            ].map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={item.onClick}
                  className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                    item.active ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  {item.label}
                  {item.badge > 0 && (
                    <span className="absolute right-[22%] top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">
                      {item.badge}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </nav>

        {/* Botão flutuante (celular): novo lançamento / nova compra no cartão */}
        <button
          type="button"
          onClick={() => {
            if (activeView === 'card_statement') {
              setShowCardAddForm(true)
            } else {
              setEditingTransaction(null)
              setIsTxModalOpen(true)
            }
          }}
          aria-label={activeView === 'card_statement' ? 'Adicionar compra' : 'Novo lançamento'}
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg shadow-blue-600/40 md:hidden"
        >
          <Plus className="h-7 w-7" />
        </button>
      </div>

      {/* Input oculto para restaurar backup */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json"
        onChange={handleImportBackup}
        className="hidden"
      />

      {/* Central de Alertas (painel lateral) */}
      <DueAlertsDrawer
        isOpen={isAlertsDrawerOpen}
        currentMonthKey={monthKey}
        alertTransactions={alertTransactions}
        webAlertsEnabled={webAlertsEnabled}
        notificationPermission={notificationPermission}
        onClose={() => setIsAlertsDrawerOpen(false)}
        onToggleWebAlerts={handleToggleWebAlerts}
        onTestWebAlert={() => sendWebNotification(alertTransactions)}
        onPayClick={(tx) => setPayingTransaction(tx)}
        onDeleteClick={handleDeleteTransaction}
        onGoToMonth={(targetMonth) => {
          setMonthKey(targetMonth)
          setSelectedCategoryId(null)
        }}
      />

      {/* Assistente IA (Chat e Voz) */}
      <AiAssistantDrawer
        isOpen={isAssistantOpen}
        hasGeminiKey={hasGeminiKey}
        currentMonthKey={monthKey}
        activeView={activeView === 'card_statement' ? 'card_statement' : 'dashboard'}
        categories={categories}
        transactions={transactions}
        cardItems={cardItems}
        onClose={() => setIsAssistantOpen(false)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onExecuteActions={handleExecuteAssistantActions}
        onRestoreSnapshot={handleRestoreAssistantSnapshot}
      />

      {/* Modais */}
      <TransactionModal
        isOpen={isTxModalOpen}
        monthKey={monthKey}
        categories={categories}
        goals={goals}
        editingTransaction={editingTransaction}
        onClose={() => {
          setIsTxModalOpen(false)
          setEditingTransaction(null)
        }}
        onSave={handleSaveTransaction}
      />

      <PayTransactionModal
        transaction={payingTransaction}
        onClose={() => setPayingTransaction(null)}
        onConfirm={handleConfirmPayment}
      />

      <CategoryManagerModal
        isOpen={isCatModalOpen}
        categories={categories}
        onClose={() => setIsCatModalOpen(false)}
        onAddCategory={handleAddCategory}
        onToggleCategory={handleToggleCategory}
      />

      <SmartImportModal
        isOpen={isImportModalOpen}
        monthKey={monthKey}
        defaultDestination={importDefaultDest}
        categories={categories}
        existingTransactions={transactions}
        existingCardItems={cardItems}
        onClose={() => setIsImportModalOpen(false)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onImportMonthly={handleBatchImport}
        onImportCardStatement={handleImportCardStatement}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        session={authSession}
        onMessage={(message) => showToast(message)}
      />

      {authSession && (
        <>
          <AdminUsersModal
            isOpen={isAdminModalOpen}
            session={authSession}
            onClose={() => {
              setIsAdminModalOpen(false)
              void refreshPending()
            }}
            appName="SWR Finanças"
            appUrl="https://financas.swrdev.com.br/"
            accent="teal"
            subtitle="Compartilhado com o SWR Compras"
            approvedMessage={(name) =>
              `Oi${name.trim() ? `, ${name.trim().split(/\s+/)[0]}` : ''}! Seu acesso ao SWR Finanças foi liberado. Entre em: https://financas.swrdev.com.br/\n\nPara instalar no celular (iPhone ou Android): https://financas.swrdev.com.br/app/`
            }
            inviteMessage={() =>
              'Oi! Use o SWR Finanças para organizar as contas do mês: https://financas.swrdev.com.br/\n\nPara instalar no celular (iPhone ou Android), veja o passo a passo: https://financas.swrdev.com.br/app/\n\nCrie sua conta e aguarde a aprovação.'
            }
            onChanged={refreshPending}
          />
          <ProfileModal
            isOpen={isProfileModalOpen}
            session={authSession}
            avatarDataUrl={avatarDataUrl}
            onClose={() => setIsProfileModalOpen(false)}
            onSaveProfile={handleSaveProfile}
          />
        </>
      )}

      <InstallAppModal
        open={isInstallOpen}
        onClose={() => setIsInstallOpen(false)}
        appName="SWR Finanças"
        url={FIN_URL}
        accent={PWA_ACCENT}
      />
      <InstallHint appName="SWR Finanças" url={FIN_URL} accent={PWA_ACCENT} storageKey="swr_financas_install_hint_v1" />
      <PwaStatusBanners accent={PWA_ACCENT} />

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xl ring-1 ring-white/10 dark:bg-blue-600">
          {toast}
        </div>
      )}
    </div>
  )
}
