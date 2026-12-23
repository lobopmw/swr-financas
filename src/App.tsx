import {
  Bell,
  BellRing,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  CreditCard,
  EyeOff,
  FileUp,
  Landmark,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Plus,
  Settings,
  Smartphone,
  Sparkles,
  Sun,
  Target,
  X,
  PiggyBank,
  CalendarDays,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AdminUsersModal } from './components/AdminUsersModal'
import { usePendingUsers } from './hooks/usePendingUsers'
import { useBankAutoSync } from './hooks/useBankAutoSync'
import { BankPendingBanner } from './components/BankPendingBanner'
import { CardLimitSummary } from './components/CardLimitSummary'
import { CheckingBalanceCard } from './components/CheckingBalanceCard'
import { AiAssistantDrawer, type AssistantUndoSnapshot } from './components/AiAssistantDrawer'
import { AppsAndUpdatesView } from './components/AppsAndUpdatesView'
import { AuthGateScreen } from './components/AuthGateScreen'
import { BudgetMiniCard, BudgetsView } from './components/BudgetsView'
import { UnconfirmedPlannedCard } from './components/UnconfirmedPlannedCard'
import { AgendaView } from './components/AgendaView'
import { MonthReportCard } from './components/MonthReportCard'
import { setCategoryBudget } from './logic/budget'
import { getTransferIds } from './logic/transfers'
import { applyPlannedMatches, type PlannedMatchConfirm } from './logic/matchPlanned'
import { applyToFutureSeries, findSeriesMonths } from './logic/fixedSeries'
import {
  addInstallmentPurchase,
  removeInstallmentPurchase,
  type InstallmentPurchase,
} from './logic/cardPurchase'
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
import { useUpdateAvailable } from './pwa/pwa'
import { SwrLogo } from './components/SwrLogo'
import { SystemHubView } from './components/SystemHubView'
import { VIEW_THEMES, type ActiveViewId } from './theme/viewThemes'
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
  loadCardSummaries,
  loadBankEnabled,
  loadBankLastSync,
  loadCategories,
  loadCategoryRules,
  loadDebts,
  loadGoals,
  loadNotes,
  loadTheme,
  loadTransactions,
  loadWebAlertsEnabled,
  parseBackupJson,
  saveAvatar,
  saveBankEnabled,
  saveBankLastSync,
  saveCardItems,
  saveCardSummaries,
  saveCategories,
  saveCategoryRules,
  saveDebts,
  saveGoals,
  saveNotes,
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
import type {
  CardStatementSummary,
  Category,
  CategoryRule,
  CreditCardItem,
  Debt,
  FinanceNote,
  Goal,
  Transaction,
  TransactionType,
} from './types/finance'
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
  const [activeView, setActiveView] = useState<ActiveViewId>('dashboard')
  const [showCardAddForm, setShowCardAddForm] = useState(false)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const pwaUpdate = useUpdateAvailable()
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [avatarDataUrl, setAvatarDataUrl] = useState<string>(loadAvatar)

  const [monthKey, setMonthKey] = useState<string>(getCurrentMonthKey)
  const [categories, setCategories] = useState<Category[]>(loadCategories)
  const [transactions, setTransactions] = useState<Transaction[]>(loadTransactions)
  const [cardItems, setCardItems] = useState<CreditCardItem[]>(loadCardItems)
  const [cardSummaries, setCardSummaries] = useState<CardStatementSummary[]>(loadCardSummaries)
  const [debts, setDebts] = useState<Debt[]>(loadDebts)
  const [goals, setGoals] = useState<Goal[]>(loadGoals)
  const [notes, setNotes] = useState<FinanceNote[]>(loadNotes)
  const [categoryRules, setCategoryRules] = useState<CategoryRule[]>(loadCategoryRules)
  const [bankEnabled, setBankEnabled] = useState(loadBankEnabled)
  const [bankLastSync, setBankLastSync] = useState<string | null>(loadBankLastSync)
  const [autoSyncBank, setAutoSyncBank] = useState(false)
  const [reviewBankPending, setReviewBankPending] = useState(false)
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
    const el = document.documentElement
    el.classList.toggle('dark', theme === 'dark')
    el.style.backgroundColor = theme === 'dark' ? '#070c18' : '#f1f5f9'
    el.style.colorScheme = theme === 'dark' ? 'dark' : 'light'
  }, [theme])

  // Atualiza a cor da barra superior da janela PWA/Desktop conforme a paleta do menu ativo
  useEffect(() => {
    const color =
      theme === 'dark'
        ? VIEW_THEMES[activeView].themeColorDark
        : VIEW_THEMES[activeView].themeColorLight
    let meta = document.querySelector('meta[name="theme-color"]')
    if (!meta) {
      meta = document.createElement('meta')
      meta.setAttribute('name', 'theme-color')
      document.head.appendChild(meta)
    }
    meta.setAttribute('content', color)
  }, [activeView, theme])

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
  // Sincronização automática do BB: busca sozinho e deixa na fila para revisar.
  const bankAuto = useBankAutoSync({
    enabled: bankEnabled && isAuthorized,
    bankLastSync,
    categories,
    categoryRules,
    transactions,
    cardItems,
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
    cardSummaries,
    debts,
    goals,
    notes,
    categoryRules,
    avatarDataUrl: avatarDataUrl || undefined,
  })
  localSnapRef.current = {
    version: 3,
    updatedAt: '',
    categories,
    transactions,
    cardItems,
    cardSummaries,
    debts,
    goals,
    notes,
    categoryRules,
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
        setCardSummaries(Array.isArray(next.cardSummaries) ? next.cardSummaries : [])
        setDebts(Array.isArray(next.debts) ? next.debts : [])
        setGoals(Array.isArray(next.goals) ? next.goals : [])
        setNotes(Array.isArray(next.notes) ? next.notes : [])
        setCategoryRules(Array.isArray(next.categoryRules) ? next.categoryRules : [])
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

  useEffect(() => {
    saveNotes(notes)
  }, [notes])

  useEffect(() => {
    saveCategoryRules(categoryRules)
  }, [categoryRules])

  function handleLearnCategories(rules: CategoryRule[]) {
    setCategoryRules((prev) => {
      const next = new Map(prev.map((r) => [r.id, r]))
      for (const r of rules) next.set(r.id, r)
      return [...next.values()]
    })
  }

  function handleSaveNote(
    data: Omit<FinanceNote, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string,
  ) {
    const nowIso = new Date().toISOString()
    if (editingId) {
      setNotes((prev) =>
        prev.map((n) => (n.id === editingId ? { ...n, ...data, updatedAt: nowIso } : n)),
      )
      showToast('Post-it atualizado.')
    } else {
      const created: FinanceNote = {
        ...data,
        id: crypto.randomUUID(),
        createdAt: nowIso,
        updatedAt: nowIso,
      }
      setNotes((prev) => [created, ...prev])
      showToast('Post-it colado na Agenda!')
    }
  }

  function handleDeleteNote(id: string) {
    setNotes((prev) => prev.filter((n) => n.id !== id))
    showToast('Post-it removido.')
  }

  function handleToggleNotePin(id: string) {
    const nowIso = new Date().toISOString()
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, pinned: !n.pinned, updatedAt: nowIso } : n)),
    )
  }

  function handleToggleNoteDone(id: string) {
    const nowIso = new Date().toISOString()
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, done: !n.done, updatedAt: nowIso } : n)),
    )
  }

  function handleToggleNoteChecklist(noteId: string, itemId: string) {
    const nowIso = new Date().toISOString()
    setNotes((prev) =>
      prev.map((n) =>
        n.id === noteId
          ? {
              ...n,
              checklist: n.checklist.map((c) =>
                c.id === itemId ? { ...c, done: !c.done } : c,
              ),
              updatedAt: nowIso,
            }
          : n,
      ),
    )
  }

  function handleLaunchNoteAsTransaction(note: FinanceNote) {
    let amount = note.estimatedCents ? note.estimatedCents / 100 : 0
    if (amount <= 0) {
      const raw = window.prompt(`Qual o valor para lançar "${note.title}" no mês? (R$)`, '0,00')
      if (!raw) return
      const parsed = Number(raw.replace(/\./g, '').replace(',', '.').trim())
      if (!Number.isFinite(parsed) || parsed <= 0) return
      amount = Math.round(parsed * 100) / 100
    }
    const nowIso = new Date().toISOString()
    const today = new Date().toISOString().slice(0, 10)
    const txDate = today.startsWith(monthKey) ? today : `${monthKey}-10`
    const inferredCat = inferFinanceCategoryId(
      `${note.title} ${note.categoryLabel ?? ''}`,
      'expense',
      categories.filter((c) => c.type === 'expense' && c.active && c.id !== 'exp-cartao'),
    )
    const createdTx: Transaction = {
      id: crypto.randomUUID(),
      type: 'expense',
      amount,
      description: note.title,
      categoryId: inferredCat,
      date: txDate,
      status: 'pending',
      isFixed: false,
      isCreditCard: false,
      createdAt: nowIso,
    }
    setTransactions((prev) => [createdTx, ...prev])
    setNotes((prev) =>
      prev.map((n) => (n.id === note.id ? { ...n, done: true, updatedAt: nowIso } : n)),
    )
    showToast(`"${note.title}" (${formatCurrency(amount)}) lançado em ${formatMonthLabel(monthKey)}!`)
  }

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

  useEffect(() => {
    saveCardSummaries(cardSummaries)
  }, [cardSummaries])

  // Depois de qualquer alteração local: sincroniza (baixa, mescla e envia)
  useEffect(() => {
    if (!isAuthorized || !initialCloudPullDoneRef.current) return
    const timer = window.setTimeout(() => void runCloudSync(), 1200)
    return () => window.clearTimeout(timer)
  }, [categories, transactions, avatarDataUrl, cardItems, cardSummaries, debts, goals, notes, categoryRules, isAuthorized, runCloudSync])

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

  // Transferências/aplicações/pagamento de fatura aparecem na lista, mas ficam fora dos totais.
  const transferIds = useMemo(() => getTransferIds(transactions), [transactions])
  const countedTransactions = useMemo(
    () => transactions.filter((t) => !transferIds.has(t.id)),
    [transactions, transferIds],
  )
  const countedMonthTransactions = useMemo(
    () => monthTransactions.filter((t) => !transferIds.has(t.id)),
    [monthTransactions, transferIds],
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

  const alertNotes = useMemo(() => {
    const now = new Date()
    const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
    return notes
      .filter((n) => {
        if (n.done || !n.dueDate || n.alertTwoWeeksBefore === false) return false
        const [y, m, d] = n.dueDate.split('-').map(Number)
        if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return false
        const days = Math.round((Date.UTC(y, m - 1, d) - todayUtc) / 86_400_000)
        return days <= 14
      })
      .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
  }, [notes])

  const totalAlertsCount = alertTransactions.length + alertNotes.length

  useEffect(() => {
    if (
      isAuthorized &&
      !notifiedOnceRef.current &&
      webAlertsEnabled &&
      notificationPermission === 'granted' &&
      totalAlertsCount > 0
    ) {
      notifiedOnceRef.current = true
      sendWebNotification(alertTransactions, alertNotes)
    }
  }, [isAuthorized, webAlertsEnabled, notificationPermission, alertTransactions, alertNotes, totalAlertsCount])

  function sendWebNotification(items: Transaction[], noteItems: FinanceNote[] = []) {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    const total = items.length + noteItems.length
    if (total === 0) return

    let body = ''
    if (items.length > 0) {
      const first = items[0]
      const due = getDueInfo(first)
      body =
        total === 1
          ? `${first.description} (${due.label}) — ${formatCurrency(getRemainingAmount(first))}`
          : `Você tem ${total} alertas pendentes. Ex: ${first.description} (${due.label}).`
    } else {
      const firstNote = noteItems[0]
      const dateBr = firstNote.dueDate ? firstNote.dueDate.split('-').reverse().join('/') : ''
      body =
        total === 1
          ? `Lembrete: ${firstNote.title} (${dateBr})`
          : `Você tem ${total} Post-its agendados nos próximos 14 dias. Ex: ${firstNote.title} (${dateBr}).`
    }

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
      if (totalAlertsCount > 0) {
        sendWebNotification(alertTransactions, alertNotes)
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

    for (const t of countedMonthTransactions) {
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
  }, [countedMonthTransactions])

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
    applyToFuture?: boolean,
  ) {
    let nextTransactions: Transaction[]
    let recurrencesAdded = 0

    if (editingId) {
      const original = transactions.find((t) => t.id === editingId)
      let updated = transactions.map((t) => (t.id === editingId ? { ...t, ...data } : t))
      let seriesUpdated = 0
      if (applyToFuture && original) {
        // Série achada pela descrição ANTERIOR (a edição pode ter mudado a descrição).
        const result = applyToFutureSeries(
          original,
          { amount: data.amount, description: data.description, categoryId: data.categoryId },
          updated,
        )
        updated = result.transactions
        seriesUpdated = result.updated
      }
      // "Só este mês" num fixo: não projeta uma série nova com o valor/descrição editados.
      let extra = applyToFuture === false ? [] : buildFixedRecurrences(data, updated, 12)
      if (applyToFuture && original) {
        // Meses que já têm a série (ex.: já recebido com a descrição antiga) não ganham outra cópia.
        const seriesMonths = findSeriesMonths(original, transactions)
        extra = extra.filter((t) => !seriesMonths.has(getTransactionMonthKey(t)))
      }
      recurrencesAdded = extra.length
      nextTransactions = [...extra, ...updated]
      setTransactions(nextTransactions)
      showToast(
        seriesUpdated > 0
          ? `Lançamento atualizado neste mês e em mais ${seriesUpdated} ${seriesUpdated === 1 ? 'mês' : 'meses'}.`
          : recurrencesAdded > 0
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

  /** Devolve a mensagem de erro (o modal continua aberto) ou null quando lançou. */
  function handleSaveInstallmentPurchase(
    purchase: InstallmentPurchase,
    replacedIds: string[],
  ): string | null {
    const result = addInstallmentPurchase(purchase, transactions, cardItems, replacedIds)
    if (!result.ok) return result.error
    setTransactions(result.transactions)
    setCardItems(result.cardItems)
    setEditingTransaction(null)
    showToast(
      `${purchase.description}: ${purchase.count} parcelas nas faturas de ${result.cardName}, de ${formatMonthLabel(purchase.firstMonth)} a ${formatMonthLabel(result.lastMonth)}.`,
    )
    return null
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

  function handleBatchImport(
    items: Omit<Transaction, 'id' | 'createdAt'>[],
    matches: PlannedMatchConfirm[] = [],
  ) {
    if (items.length === 0 && matches.length === 0) return
    const nowIso = new Date().toISOString()
    const created: Transaction[] = items.map((item) => ({
      ...item,
      id: crypto.randomUUID(),
      createdAt: nowIso,
    }))
    // Previstos confirmados pelo banco viram pagos/recebidos (sem lançamento novo).
    setTransactions((prev) => [...created, ...applyPlannedMatches(prev, matches)])
    // Navega automaticamente para o mês do primeiro item importado se for diferente
    const firstMonth = created[0]?.date.slice(0, 7)
    if (firstMonth && firstMonth !== monthKey) {
      setMonthKey(firstMonth)
    }
    const parts: string[] = []
    if (created.length > 0) {
      parts.push(`${created.length} ${created.length === 1 ? 'lançamento importado' : 'lançamentos importados'}`)
    }
    if (matches.length > 0) {
      parts.push(`${matches.length} ${matches.length === 1 ? 'previsto confirmado pelo banco' : 'previstos confirmados pelo banco'}`)
    }
    showToast(`${parts.join(' e ')} com sucesso!`)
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
    const hasSummary = Boolean(statementMeta?.invoiceTotal && statementMeta.invoiceTotal > 0)
    if (items.length === 0 && !hasSummary) return
    const nowIso = new Date().toISOString()

    let nextAllCardItems = cardItems
    if (items.length > 0) {
      const created: CreditCardItem[] = items.map((it) => ({
        ...it,
        id: crypto.randomUUID(),
        createdAt: nowIso,
      }))

      // Ao importar uma fatura fechada (PDF/lote), substitui os itens antigos daquele mês para evitar duplicação
      const shouldReplaceMonth =
        (!statementMeta?.isOpenInvoice && (Boolean(statementMeta) || created.length >= 5))
      const baseItems = shouldReplaceMonth
        ? cardItems.filter((it) => it.monthKey !== targetMonthKey)
        : cardItems
      nextAllCardItems = [...created, ...baseItems]
      setCardItems(nextAllCardItems)
    }

    if (hasSummary && statementMeta && statementMeta.invoiceTotal) {
      const summaryRecord: CardStatementSummary = {
        id: targetMonthKey,
        monthKey: targetMonthKey,
        cardName: statementMeta.cardName || 'Banco do Brasil',
        cardBrand: statementMeta.cardBrand || undefined,
        isOpenInvoice: Boolean(statementMeta.isOpenInvoice),
        invoiceTotal: statementMeta.invoiceTotal,
        dueDate: statementMeta.dueDate || undefined,
        bestPurchaseDay: statementMeta.bestPurchaseDay || undefined,
        overdueAmount: statementMeta.overdueAmount ?? undefined,
        singlePurchasesTotal: statementMeta.singlePurchasesTotal ?? undefined,
        installmentPurchasesTotal: statementMeta.installmentPurchasesTotal ?? undefined,
        installmentInvoicesTotal: statementMeta.installmentInvoicesTotal ?? undefined,
        creditsAndPayments: statementMeta.creditsAndPayments ?? undefined,
        nextInvoicesTotal: statementMeta.nextInvoicesTotal ?? undefined,
        updatedAt: nowIso,
      }
      setCardSummaries((prev) => [
        summaryRecord,
        ...prev.filter((s) => s.monthKey !== targetMonthKey),
      ])
    }

    if (updatePanelTotal) {
      const monthSum = nextAllCardItems
        .filter((it) => it.monthKey === targetMonthKey)
        .reduce((s, it) => s + it.amount, 0)
      const officialTotal = statementMeta?.invoiceTotal ?? monthSum
      handleSyncCardTotalToMonthly(officialTotal, targetMonthKey, statementMeta)
    }

    setMonthKey(targetMonthKey)
    setActiveView('card_statement')
    if (items.length === 0 && hasSummary) {
      showToast(
        `${statementMeta?.isOpenInvoice ? 'Prévia da fatura aberta' : 'Resumo da fatura'} de ${formatMonthLabel(targetMonthKey)} salvo!`,
      )
    } else {
      showToast(
        `${items.length} ${items.length === 1 ? 'compra adicionada' : 'compras adicionadas'} à fatura de ${formatMonthLabel(targetMonthKey)}!`,
      )
    }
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
    const purchaseId = cardItems.find((it) => it.id === id)?.purchaseId
    if (purchaseId) {
      const result = removeInstallmentPurchase(purchaseId, transactions, cardItems, cardSummaries)
      if (result.removed === 0) {
        showToast('As faturas desta compra já estão pagas. Nada foi removido.')
        return
      }
      if (
        !window.confirm(
          `Esta compra é parcelada. Remover ${result.removed} parcela(s) das faturas ainda não pagas e descontar do total delas?`,
        )
      ) {
        return
      }
      setTransactions(result.transactions)
      setCardItems(result.cardItems)
      showToast(`Compra parcelada removida (${result.removed} parcelas).`)
      return
    }
    setCardItems((prev) => prev.filter((it) => it.id !== id))
    showToast('Item removido da fatura.')
  }

  function handleClearMonthCardItems() {
    const itemsInMonth = cardItems.filter((it) => it.monthKey === monthKey)
    const summaryInMonth = cardSummaries.find((s) => s.monthKey === monthKey)
    const cardTxsInMonth = transactions.filter(
      (t) =>
        t.type === 'expense' &&
        t.isCreditCard &&
        (getTransactionMonthKey(t) === monthKey || t.date.startsWith(monthKey)),
    )
    if (itemsInMonth.length === 0 && cardTxsInMonth.length === 0 && !summaryInMonth) return

    const parts: string[] = []
    if (summaryInMonth) parts.push('resumo da fatura')
    if (itemsInMonth.length > 0) parts.push(`${itemsInMonth.length} compra(s) detalhada(s)`)
    if (cardTxsInMonth.length > 0)
      parts.push(`${cardTxsInMonth.length} lançamento(s) de cartão no Painel`)

    if (
      !window.confirm(
        `Zerar completamente a fatura de ${formatMonthLabel(monthKey)}?\n\nIsso removerá ${parts.join(', ')} (inclusive pagos ou manuais).`,
      )
    ) {
      return
    }

    const nextCardItems = cardItems.filter((it) => it.monthKey !== monthKey)
    const nextCardSummaries = cardSummaries.filter((s) => s.monthKey !== monthKey)
    const removeIds = new Set(cardTxsInMonth.map((t) => t.id))
    const nextTransactions = transactions.filter((t) => !removeIds.has(t.id))

    setCardItems(nextCardItems)
    setCardSummaries(nextCardSummaries)
    setTransactions(nextTransactions)

    showToast(`Fatura de ${formatMonthLabel(monthKey)} zerada completamente.`)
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
                  ? VIEW_THEMES.dashboard.navActiveClass
                  : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white'
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition ${
                  activeView === 'dashboard'
                    ? VIEW_THEMES.dashboard.navIconActiveClass
                    : VIEW_THEMES.dashboard.navIconIdleClass
                }`}
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
              </span>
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
                  ? VIEW_THEMES.card_statement.navActiveClass
                  : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition ${
                    activeView === 'card_statement'
                      ? VIEW_THEMES.card_statement.navIconActiveClass
                      : VIEW_THEMES.card_statement.navIconIdleClass
                  }`}
                >
                  <CreditCard className="h-3.5 w-3.5" />
                </span>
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
                  ? VIEW_THEMES.budgets.navActiveClass
                  : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white'
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition ${
                  activeView === 'budgets'
                    ? VIEW_THEMES.budgets.navIconActiveClass
                    : VIEW_THEMES.budgets.navIconIdleClass
                }`}
              >
                <PiggyBank className="h-3.5 w-3.5" />
              </span>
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
                  ? VIEW_THEMES.calendar.navActiveClass
                  : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white'
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition ${
                  activeView === 'calendar'
                    ? VIEW_THEMES.calendar.navIconActiveClass
                    : VIEW_THEMES.calendar.navIconIdleClass
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" />
              </span>
              <span className="flex-1 text-left">Agenda</span>
              {notes.filter((n) => !n.done).length > 0 && (
                <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                  {notes.filter((n) => !n.done).length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveView('hidden_expenses')
                setIsMobileMenuOpen(false)
              }}
              className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition ${
                activeView === 'hidden_expenses'
                  ? VIEW_THEMES.hidden_expenses.navActiveClass
                  : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white'
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition ${
                  activeView === 'hidden_expenses'
                    ? VIEW_THEMES.hidden_expenses.navIconActiveClass
                    : VIEW_THEMES.hidden_expenses.navIconIdleClass
                }`}
              >
                <EyeOff className="h-3.5 w-3.5" />
              </span>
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
                  ? VIEW_THEMES.debts.navActiveClass
                  : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white'
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition ${
                  activeView === 'debts'
                    ? VIEW_THEMES.debts.navIconActiveClass
                    : VIEW_THEMES.debts.navIconIdleClass
                }`}
              >
                <Landmark className="h-3.5 w-3.5" />
              </span>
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
                  ? VIEW_THEMES.goals.navActiveClass
                  : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white'
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition ${
                  activeView === 'goals'
                    ? VIEW_THEMES.goals.navIconActiveClass
                    : VIEW_THEMES.goals.navIconIdleClass
                }`}
              >
                <Target className="h-3.5 w-3.5" />
              </span>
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
              {totalAlertsCount > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                  {totalAlertsCount}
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

        {/* Utilitários compactos: páginas dedicadas com paleta própria */}
        <div className="space-y-1 border-t border-slate-200/70 pt-2.5 dark:border-slate-800/70">
          <button
            type="button"
            onClick={() => {
              setActiveView('apps')
              setIsMobileMenuOpen(false)
              window.scrollTo({ top: 0 })
            }}
            className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-[13px] transition ${
              activeView === 'apps'
                ? VIEW_THEMES.apps.navActiveClass
                : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition ${
                  activeView === 'apps'
                    ? VIEW_THEMES.apps.navIconActiveClass
                    : VIEW_THEMES.apps.navIconIdleClass
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
              </span>
              Apps & Atualização
            </span>
            {pwaUpdate.available && (
              <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                Nova
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveView('settings')
              setIsMobileMenuOpen(false)
              window.scrollTo({ top: 0 })
            }}
            className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-[13px] transition ${
              activeView === 'settings'
                ? VIEW_THEMES.settings.navActiveClass
                : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition ${
                  activeView === 'settings'
                    ? VIEW_THEMES.settings.navIconActiveClass
                    : VIEW_THEMES.settings.navIconIdleClass
                }`}
              >
                <Settings className="h-3.5 w-3.5" />
              </span>
              Configurações & Dados
            </span>
            {pendingUsersCount > 0 && (
              <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {pendingUsersCount}
              </span>
            )}
          </button>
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
      {/* Sidebar Desktop fixa com leve matiz do menu ativo */}
      <aside
        className="sticky top-0 hidden h-dvh w-64 shrink-0 border-r border-slate-200 bg-white transition-colors duration-500 dark:border-white/10 lg:block"
        style={theme === 'dark' ? { backgroundColor: VIEW_THEMES[activeView].sidebarBgDark } : undefined}
      >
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

      {/* Área principal com gradiente luminoso de página inteira na cor do menu ativo */}
      <div
        className="relative flex min-w-0 flex-1 flex-col transition-all duration-500"
        style={
          {
            background:
              theme === 'dark'
                ? VIEW_THEMES[activeView].pageBgDark
                : VIEW_THEMES[activeView].pageBgLight,
            '--view-glass-bg': VIEW_THEMES[activeView].glassBgDark,
            '--view-glass-border': VIEW_THEMES[activeView].glassBorderDark,
          } as React.CSSProperties
        }
      >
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

        <main className="view-themed-main w-full flex-1 space-y-4 px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-3 sm:space-y-5 sm:px-6 sm:pt-5 lg:px-8 lg:pb-5 2xl:px-10">
          {/* Hero Header Card (com paleta gradiente dinâmica por menu) */}
          <section
            className={`hero-card rounded-2xl border p-5 shadow-xs backdrop-blur-xs transition-colors duration-300 ${activeView === 'card_statement' ? 'fatura-escala max-md:p-3 md:px-5 md:py-3' : 'sm:p-6'} ${VIEW_THEMES[activeView].heroCardClass}`}
          >
            {/* Na Fatura: título e controles na 1ª linha, pills na 2ª (a coluna da esquerda vira "contents") */}
            <div
              className={`flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between ${
                activeView === 'card_statement' ? 'xl:flex-wrap xl:gap-x-5 xl:gap-y-2' : 'md:gap-5'
              }`}
            >
              <div
                className={
                  activeView === 'card_statement'
                    ? 'flex min-w-0 flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:gap-x-6 md:gap-y-2 xl:contents'
                    : 'space-y-3'
                }
              >
                <div
                  className={`hidden items-center gap-3.5 md:flex ${
                    activeView === 'card_statement' ? 'xl:min-w-0 xl:flex-1' : ''
                  }`}
                >
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-all duration-300 ${VIEW_THEMES[activeView].heroIconClass}`}
                  >
                    {activeView === 'card_statement' ? (
                      <CreditCard className="h-6 w-6" />
                    ) : activeView === 'budgets' ? (
                      <PiggyBank className="h-6 w-6" />
                    ) : activeView === 'calendar' ? (
                      <CalendarDays className="h-6 w-6" />
                    ) : activeView === 'hidden_expenses' ? (
                      <EyeOff className="h-6 w-6" />
                    ) : activeView === 'debts' ? (
                      <Landmark className="h-6 w-6" />
                    ) : activeView === 'goals' ? (
                      <Target className="h-6 w-6" />
                    ) : activeView === 'apps' ? (
                      <Smartphone className="h-6 w-6" />
                    ) : activeView === 'settings' ? (
                      <Settings className="h-6 w-6" />
                    ) : (
                      <LayoutDashboard className="h-6 w-6" />
                    )}
                  </div>
                  <div>
                    <h1
                      className={`font-extrabold tracking-tight text-slate-900 dark:text-white ${
                        activeView === 'card_statement' ? 'text-xl' : 'text-2xl sm:text-3xl'
                      }`}
                    >
                      {VIEW_THEMES[activeView].title}
                    </h1>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
                      Olá, <strong className="text-slate-700 dark:text-slate-200">{firstName}</strong> ·{' '}
                      {activeView === 'card_statement'
                        ? `${monthCardItems.length} ${monthCardItems.length === 1 ? 'compra detalhada' : 'compras detalhadas'} em ${formatMonthLabel(monthKey)}`
                        : activeView === 'apps'
                          ? 'Atualize o sistema ou baixe o aplicativo Android'
                          : activeView === 'settings'
                            ? 'Categorias, IA, usuários, importação e backup em um só lugar'
                            : `${monthTransactions.length} ${monthTransactions.length === 1 ? 'lançamento' : 'lançamentos'} em ${formatMonthLabel(monthKey)}`}
                    </p>
                  </div>
                </div>

                {/* Pills de status (no celular: uma linha que desliza) */}
                <div
                  className={`-mx-1 flex items-center gap-2 overflow-x-auto px-1 [scrollbar-width:none] md:flex-wrap md:overflow-visible [&>*]:shrink-0 [&>*]:whitespace-nowrap ${
                    activeView === 'card_statement' ? 'xl:order-last xl:basis-full' : ''
                  }`}
                >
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

                  {totalAlertsCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setIsAlertsDrawerOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-500/30 transition hover:bg-amber-500/25 dark:text-amber-300"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                      {totalAlertsCount}{' '}
                      {totalAlertsCount === 1
                        ? 'vencimento / lembrete em alerta'
                        : 'vencimentos / lembretes em alerta'}
                    </button>
                  )}
                </div>
              </div>

              {/* Controles à direita do Hero (na Fatura, sempre numa linha só no computador) */}
              <div
                className={`flex flex-wrap items-center gap-2.5 ${
                  activeView === 'card_statement'
                    ? 'whitespace-nowrap lg:shrink-0 lg:flex-nowrap lg:justify-end'
                    : ''
                }`}
              >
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

                {/* Botão principal contextual (na paleta gradiente do menu ativo) */}
                {activeView === 'card_statement' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setImportDefaultDest('credit_card')
                      setIsImportModalOpen(true)
                    }}
                    className={`hidden items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-md transition md:inline-flex ${VIEW_THEMES[activeView].ctaClass}`}
                  >
                    <FileUp className="h-4 w-4" />
                    Importar fatura (PDF)
                  </button>
                ) : (
                  <>
                  {bankEnabled && isAuthorized && (
                    <button
                      type="button"
                      onClick={() => {
                        setAutoSyncBank(true)
                        setImportDefaultDest('monthly')
                        setIsImportModalOpen(true)
                      }}
                      title="Buscar no Banco do Brasil os lançamentos novos desde a última vez"
                      className="inline-flex items-center gap-2 rounded-xl border border-yellow-500/50 bg-yellow-400/15 px-3 py-2.5 text-sm font-semibold text-yellow-700 transition hover:bg-yellow-400/25 dark:text-yellow-300"
                    >
                      <Landmark className="h-4 w-4" />
                      <span className="hidden sm:inline">Sincronizar BB</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTransaction(null)
                      setIsTxModalOpen(true)
                    }}
                    className={`hidden items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-md transition md:inline-flex ${VIEW_THEMES[activeView].ctaClass}`}
                  >
                    <Sparkles className="h-4 w-4" />
                    Novo lançamento
                  </button>
                  </>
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

          {activeView === 'dashboard' && (
            // Saldo e limite lado a lado; se um dos dois não vier do banco, o outro ocupa a linha.
            <div className="fatura-escala flex flex-col gap-4 empty:hidden xl:flex-row [&>*]:min-w-0 [&>*]:flex-1">
              <CheckingBalanceCard snapshot={bankAuto.balance} transactions={countedTransactions} />
              <CardLimitSummary
                snapshot={bankAuto.cardLimits}
                onOpenStatement={() => setActiveView('card_statement')}
              />
            </div>
          )}

          {activeView === 'dashboard' && (
            <BankPendingBanner
              items={bankAuto.pending}
              onReview={() => {
                setAutoSyncBank(false)
                setReviewBankPending(true)
                setImportDefaultDest('monthly')
                setIsImportModalOpen(true)
              }}
              onDismiss={() => {
                bankAuto.dismissAll()
                showToast('Lançamentos dispensados. Continuam disponíveis no Sincronizar BB.')
              }}
            />
          )}

          {activeView === 'budgets' ? (
            <div className="space-y-5">
            {bankEnabled && (
              <UnconfirmedPlannedCard
                monthTransactions={countedMonthTransactions}
                onPay={(tx) => setPayingTransaction(tx)}
              />
            )}
            <BudgetsView
              monthTransactions={countedMonthTransactions}
              categories={categories}
              monthCardItems={monthCardItems}
              monthLabel={formatMonthLabel(monthKey)}
              onSetBudget={(id, value) => {
                setCategories((prev) => setCategoryBudget(prev, id, value))
                showToast(value && value > 0 ? 'Limite salvo.' : 'Limite removido.')
              }}
            />
            </div>
          ) : activeView === 'calendar' ? (
            <AgendaView
              transactions={countedTransactions}
              categories={categories}
              monthKey={monthKey}
              notes={notes}
              onPay={(tx) => setPayingTransaction(tx)}
              onSaveNote={handleSaveNote}
              onDeleteNote={handleDeleteNote}
              onTogglePin={handleToggleNotePin}
              onToggleDone={handleToggleNoteDone}
              onToggleChecklistItem={handleToggleNoteChecklist}
              onLaunchAsTransaction={handleLaunchNoteAsTransaction}
            />
          ) : activeView === 'hidden_expenses' ? (
            <HiddenExpensesView
              monthKey={monthKey}
              transactions={countedTransactions}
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
              transactions={countedTransactions}
              debts={debts}
              goals={goals}
              onSaveGoal={handleSaveGoal}
              onDeleteGoal={handleDeleteGoal}
              onAdjustGoalSaved={handleAdjustGoalSaved}
            />
          ) : activeView === 'apps' ? (
            <AppsAndUpdatesView onOpenInstallPwa={() => setIsInstallOpen(true)} />
          ) : activeView === 'settings' ? (
            <SystemHubView
              isAdmin={isAdmin}
              pendingUsersCount={pendingUsersCount}
              hasGeminiKey={hasGeminiKey}
              hasMonthTransactions={monthTransactions.length > 0}
              hasPreviousFixed={previousFixedTransactions.length > 0}
              onOpenImport={() => {
                setImportDefaultDest('credit_card')
                setIsImportModalOpen(true)
              }}
              onOpenCategories={() => setIsCatModalOpen(true)}
              onOpenAiSettings={() => setIsSettingsOpen(true)}
              onOpenAdminUsers={() => setIsAdminModalOpen(true)}
              onProjectFixed12={handleProjectAllFixedFor12Months}
              onCopyPreviousFixed={handleCopyFixedFromPreviousMonth}
              onExportCsv={() => exportMonthCsv(monthKey, monthTransactions, categories)}
              onExportJson={() =>
                exportBackupJson(categories, transactions, cardItems, cardSummaries)
              }
              onRestoreBackup={() => fileInputRef.current?.click()}
              onPurgeOldMonths={handlePurgeBeforeDecember2026}
            />
          ) : activeView === 'card_statement' ? (
            <CreditCardStatementView
              monthKey={monthKey}
              categories={categories}
              cardTransaction={
                [...creditCardsInMonth].sort((a, b) => b.amount - a.amount)[0] ?? null
              }
              cardSummary={cardSummaries.find((s) => s.monthKey === monthKey) ?? null}
              cardLimits={bankAuto.cardLimits}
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
                cardSummary={cardSummaries.find((s) => s.monthKey === monthKey) ?? null}
                onPayCard={(card) => setPayingTransaction(card)}
                onOpenStatement={() => setActiveView('card_statement')}
              />

              {/* Grade principal: Lançamentos + Gráfico por categoria */}
              <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
                <div className="lg:col-span-7 xl:col-span-8">
                  <TransactionList
                    transactions={monthTransactions}
                    transferIds={transferIds}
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
                  {bankEnabled && (
                    <UnconfirmedPlannedCard
                      monthTransactions={countedMonthTransactions}
                      onPay={(tx) => setPayingTransaction(tx)}
                      maxItems={4}
                    />
                  )}
                  <BudgetMiniCard
                    monthTransactions={countedMonthTransactions}
                    categories={categories}
                    monthCardItems={monthCardItems}
                    onOpen={() => {
                      setActiveView('budgets')
                      window.scrollTo({ top: 0 })
                    }}
                  />
                  <MonthReportCard
                    monthKey={monthKey}
                    transactions={countedTransactions}
                    cardItems={cardItems}
                    categories={categories}
                  />
                  <CategoryBreakdown
                    transactions={countedMonthTransactions}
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
                badge: totalAlertsCount,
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
        alertNotes={alertNotes}
        webAlertsEnabled={webAlertsEnabled}
        notificationPermission={notificationPermission}
        onClose={() => setIsAlertsDrawerOpen(false)}
        onToggleWebAlerts={handleToggleWebAlerts}
        onTestWebAlert={() => sendWebNotification(alertTransactions, alertNotes)}
        onPayClick={(tx) => setPayingTransaction(tx)}
        onDeleteClick={handleDeleteTransaction}
        onGoToMonth={(targetMonth) => {
          setMonthKey(targetMonth)
          setSelectedCategoryId(null)
        }}
        onLaunchNote={handleLaunchNoteAsTransaction}
        onToggleNoteDone={handleToggleNoteDone}
        onOpenAgenda={() => setActiveView('calendar')}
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
        editingIsTransfer={editingTransaction ? transferIds.has(editingTransaction.id) : false}
        onClose={() => {
          setIsTxModalOpen(false)
          setEditingTransaction(null)
        }}
        onSave={handleSaveTransaction}
        transactions={transactions}
        cardItems={cardItems}
        onSaveInstallments={handleSaveInstallmentPurchase}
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
        categoryRules={categoryRules}
        autoSyncBank={autoSyncBank}
        pendingBankItems={reviewBankPending ? bankAuto.pending : null}
        onBankItemsReviewed={bankAuto.resolve}
        onBankAccountsLoaded={bankAuto.recordAccounts}
        bankLastSync={bankLastSync}
        onBankConnected={() => {
          setBankEnabled(true)
          saveBankEnabled(true)
        }}
        onBankSynced={(isoDate) => {
          setBankLastSync(isoDate)
          saveBankLastSync(isoDate)
        }}
        onLearnCategories={handleLearnCategories}
        onClose={() => {
          setIsImportModalOpen(false)
          setAutoSyncBank(false)
          setReviewBankPending(false)
        }}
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
            subtitle="Aprovações e acessos do SWR Finanças"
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
