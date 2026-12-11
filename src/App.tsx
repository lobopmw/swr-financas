import {
  Bell,
  BellRing,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Copy,
  Download,
  FolderCog,
  Loader2,
  LogOut,
  Moon,
  Plus,
  Shield,
  Sun,
  Upload,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AdminUsersModal } from './components/AdminUsersModal'
import { AuthGateScreen } from './components/AuthGateScreen'
import { CategoryBreakdown } from './components/CategoryBreakdown'
import { CategoryManagerModal } from './components/CategoryManagerModal'
import { CreditCardSpotlight } from './components/CreditCardSpotlight'
import { DueAlertsBanner } from './components/DueAlertsBanner'
import { PayTransactionModal, type PayConfirmPayload } from './components/PayTransactionModal'
import { ProfileModal } from './components/ProfileModal'
import { SummaryCards } from './components/SummaryCards'
import { SwrLogo } from './components/SwrLogo'
import { TransactionList, type ListFilter } from './components/TransactionList'
import { TransactionModal } from './components/TransactionModal'
import {
  exportBackupJson,
  exportMonthCsv,
  loadAvatar,
  loadCategories,
  loadTheme,
  loadTransactions,
  loadWebAlertsEnabled,
  parseBackupJson,
  saveAvatar,
  saveCategories,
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
  uploadFinanceCloudBackup,
  type AuthSession,
} from './services/supabaseService'
import type { Category, Transaction, TransactionType } from './types/finance'
import {
  formatCurrency,
  formatMonthLabel,
  getCurrentMonthKey,
  getDueInfo,
  getRemainingAmount,
  moveDateToMonth,
  shiftMonthKey,
} from './utils/format'

export default function App() {
  const [authSession, setAuthSession] = useState<AuthSession | null>(getStoredAuthSession)
  const [authChecking, setAuthChecking] = useState<boolean>(() => Boolean(getStoredAuthSession()))
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle')
  const [syncError, setSyncError] = useState<string | null>(null)
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false)
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false)
  const [avatarDataUrl, setAvatarDataUrl] = useState<string>(loadAvatar)

  const [monthKey, setMonthKey] = useState<string>(getCurrentMonthKey)
  const [categories, setCategories] = useState<Category[]>(loadCategories)
  const [transactions, setTransactions] = useState<Transaction[]>(loadTransactions)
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
  const skipNextAutoUploadRef = useRef(false)

  const showToast = useCallback((message: string) => {
    setToast(message)
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev))
    }, 3800)
  }, [])

  // Tema sempre aplicado (inclusive na tela de login)
  useEffect(() => {
    saveTheme(theme)
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  // Valida sessão salva ao abrir o app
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

  // Pull inicial da nuvem assim que o usuário estiver autenticado e aprovado
  useEffect(() => {
    if (!isAuthorized || !authSession || initialCloudPullDoneRef.current) return
    initialCloudPullDoneRef.current = true

    setSyncStatus('syncing')
    setSyncError(null)
    downloadFinanceCloudBackup(authSession)
      .then((res) => {
        if (res.found && res.payload) {
          skipNextAutoUploadRef.current = true
          setCategories(res.payload.categories)
          setTransactions(res.payload.transactions)
          if (res.payload.avatarDataUrl !== undefined) {
            setAvatarDataUrl(res.payload.avatarDataUrl)
          }
          setSyncStatus('synced')
        } else {
          // Primeira vez na nuvem: envia os dados atuais para o Supabase
          return uploadFinanceCloudBackup(
            authSession,
            categories,
            transactions,
            avatarDataUrl,
          ).then(() => {
            setSyncStatus('synced')
          })
        }
      })
      .catch((err) => {
        setSyncStatus('error')
        setSyncError(err instanceof Error ? err.message : 'Erro ao sincronizar na nuvem.')
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthorized, authSession])

  // Salva localmente e faz auto-sync na nuvem com debounce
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
    if (!isAuthorized || !authSession || !initialCloudPullDoneRef.current) return
    if (skipNextAutoUploadRef.current) {
      skipNextAutoUploadRef.current = false
      return
    }

    const timer = window.setTimeout(() => {
      setSyncStatus('syncing')
      setSyncError(null)
      uploadFinanceCloudBackup(authSession, categories, transactions, avatarDataUrl)
        .then(() => setSyncStatus('synced'))
        .catch((err) => {
          setSyncStatus('error')
          setSyncError(err instanceof Error ? err.message : 'Erro ao sincronizar.')
        })
    }, 1200)

    return () => window.clearTimeout(timer)
  }, [categories, transactions, avatarDataUrl, isAuthorized, authSession])

  useEffect(() => {
    saveWebAlertsEnabled(webAlertsEnabled)
  }, [webAlertsEnabled])

  async function handleManualSync() {
    if (!authSession) return
    setSyncStatus('syncing')
    setSyncError(null)
    try {
      await uploadFinanceCloudBackup(authSession, categories, transactions, avatarDataUrl)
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
  }

  const monthTransactions = useMemo(
    () => transactions.filter((t) => t.date.startsWith(monthKey)),
    [transactions, monthKey],
  )

  const creditCardsInMonth = useMemo(
    () => monthTransactions.filter((t) => t.type === 'expense' && t.isCreditCard),
    [monthTransactions],
  )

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

  const { totalIncome, totalExpense, paidExpense, pendingExpense, pendingCount } = useMemo(() => {
    let income = 0
    let expense = 0
    let paid = 0
    let pending = 0
    let pCount = 0

    for (const t of monthTransactions) {
      if (t.type === 'income') {
        income += t.amount
      } else {
        expense += t.amount
        if (t.status === 'paid') {
          paid += t.amount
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
    }
  }, [monthTransactions])

  function handleSaveTransaction(
    data: Omit<Transaction, 'id' | 'createdAt'>,
    editingId?: string,
  ) {
    if (editingId) {
      setTransactions((prev) =>
        prev.map((t) => (t.id === editingId ? { ...t, ...data } : t)),
      )
      showToast('Lançamento atualizado.')
    } else {
      const newTx: Transaction = {
        ...data,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      }
      setTransactions((prev) => [newTx, ...prev])
      showToast(data.type === 'income' ? 'Ganho adicionado.' : 'Despesa adicionada.')
    }
    setEditingTransaction(null)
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

    if (!payload.rolloverRemainder) {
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
    const nextMonth = shiftMonthKey(currentMonth, 1)
    const totalPaidOnCurrent =
      Math.round(((target.paidAmount ?? 0) + payload.amountPaidNow) * 100) / 100
    const noteText = `Inclui ${formatCurrency(remainder)} restante da fatura de ${formatMonthLabel(currentMonth)}`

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

  function handleDeleteTransaction(id: string) {
    const target = transactions.find((t) => t.id === id)
    if (!target) return
    if (!window.confirm(`Excluir "${target.description}"?`)) return
    setTransactions((prev) => prev.filter((t) => t.id !== id))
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
        showToast('Backup restaurado com sucesso.')
      } catch {
        showToast('Não foi possível ler o arquivo de backup.')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  // Tela de carregamento de sessão
  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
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

  // Gate de autenticação (mesmas credenciais Supabase do SWR Compras)
  if (!isAuthorized) {
    return (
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
    )
  }

  const firstName = useMemo(() => {
    const rawName = authSession?.profile?.fullName?.trim()
    if (rawName) {
      return rawName.split(/\s+/)[0]
    }
    const emailPrefix = authSession?.email?.split('@')[0] ?? 'Usuário'
    return emailPrefix.charAt(0).toUpperCase() + emailPrefix.slice(1)
  }, [authSession])

  const userInitial = firstName.charAt(0).toUpperCase()

  return (
    <div className="min-h-screen bg-slate-50 pb-16 transition-colors dark:bg-slate-950">
      {/* Cabeçalho profissional em tela completa */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8 2xl:px-12">
          <SwrLogo />

          {/* Seletor de mês */}
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => {
                setMonthKey((m) => shiftMonthKey(m, -1))
                setSelectedCategoryId(null)
              }}
              className="rounded-lg p-1.5 text-slate-600 transition hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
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
              className="min-w-[152px] rounded-lg px-3 py-1 text-center text-sm font-semibold text-slate-800 hover:bg-white dark:text-white dark:hover:bg-slate-800"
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
              className="rounded-lg p-1.5 text-slate-600 transition hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              aria-label="Próximo mês"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Status de sincronização Supabase */}
            <button
              type="button"
              onClick={handleManualSync}
              title={
                syncError
                  ? `Erro na nuvem: ${syncError}`
                  : syncStatus === 'synced'
                    ? 'Sincronizado com Supabase (clique para forçar sync)'
                    : 'Sincronizar com Supabase'
              }
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
                syncStatus === 'error'
                  ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {syncStatus === 'syncing' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-500" />
              ) : syncStatus === 'error' ? (
                <CloudOff className="h-3.5 w-3.5 text-rose-500" />
              ) : (
                <Cloud className="h-3.5 w-3.5 text-teal-500" />
              )}
              <span className="hidden md:inline">
                {syncStatus === 'syncing'
                  ? 'Salvando...'
                  : syncStatus === 'error'
                    ? 'Nuvem pendente'
                    : 'Nuvem'}
              </span>
            </button>

            {/* Admin de usuários (somente se role === admin) */}
            {authSession?.profile?.role === 'admin' && (
              <button
                type="button"
                onClick={() => setIsAdminModalOpen(true)}
                title="Gerenciar usuários (Admin)"
                className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Shield className="h-4 w-4 text-teal-500" />
              </button>
            )}

            {/* Botão de Alertas Web */}
            <button
              type="button"
              onClick={handleToggleWebAlerts}
              title={
                webAlertsEnabled && notificationPermission === 'granted'
                  ? 'Alertas Web ativados (clique para desativar)'
                  : 'Ativar alertas de vencimento no navegador'
              }
              className="relative rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {webAlertsEnabled && notificationPermission === 'granted' ? (
                <BellRing className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              ) : (
                <Bell className="h-4 w-4" />
              )}
              {alertTransactions.length > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                  {alertTransactions.length}
                </span>
              )}
            </button>

            {/* Toggle Tema */}
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              title={theme === 'dark' ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
              className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Alternar tema"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Sair */}
            <button
              type="button"
              onClick={handleSignOut}
              title={`Sair (${authSession?.email})`}
              className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 transition hover:bg-rose-50 hover:text-rose-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
              aria-label="Sair"
            >
              <LogOut className="h-4 w-4" />
            </button>

            {/* Avatar + Primeiro nome do usuário logado */}
            <button
              type="button"
              onClick={() => setIsProfileModalOpen(true)}
              title="Meu perfil (trocar foto ou nome)"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white py-1.5 pl-1.5 pr-3 text-left transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800"
            >
              {avatarDataUrl ? (
                <img
                  src={avatarDataUrl}
                  alt={firstName}
                  className="h-7 w-7 rounded-full object-cover ring-1 ring-teal-500/50"
                />
              ) : (
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-blue-700 text-xs font-bold text-white">
                  {userInitial}
                </span>
              )}
              <span className="max-w-[96px] truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                {firstName}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingTransaction(null)
                setIsTxModalOpen(true)
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-700"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Novo lançamento</span>
              <span className="sm:hidden">Novo</span>
            </button>
          </div>
        </div>
      </header>

      {/* Conteúdo principal em tela completa */}
      <main className="w-full space-y-6 px-4 pt-6 sm:px-6 lg:px-8 2xl:px-12">
        {/* Aviso caso tabela finance_backups ainda precise ser criada no Supabase */}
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

        {/* Alertas de vencimento */}
        <DueAlertsBanner
          alertTransactions={alertTransactions}
          webAlertsEnabled={webAlertsEnabled}
          notificationPermission={notificationPermission}
          onToggleWebAlerts={handleToggleWebAlerts}
          onTestWebAlert={() => sendWebNotification(alertTransactions)}
          onPayClick={(tx) => setPayingTransaction(tx)}
        />

        {/* Barra de ações secundárias */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {previousFixedTransactions.length > 0 && (
              <button
                type="button"
                onClick={handleCopyFixedFromPreviousMonth}
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 transition hover:bg-teal-100 dark:border-teal-500/30 dark:bg-teal-950/50 dark:text-teal-300 dark:hover:bg-teal-950"
              >
                <Copy className="h-3.5 w-3.5" />
                Copiar fixos do mês anterior
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsCatModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <FolderCog className="h-3.5 w-3.5" />
              Categorias
            </button>
            <button
              type="button"
              onClick={() => exportMonthCsv(monthKey, monthTransactions, categories)}
              disabled={monthTransactions.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => exportBackupJson(categories, transactions)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Backup
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Upload className="h-3.5 w-3.5" />
              Restaurar
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportBackup}
              className="hidden"
            />
          </div>
        </div>

        {/* Cards de resumo */}
        <SummaryCards
          totalIncome={totalIncome}
          totalExpense={totalExpense}
          paidExpense={paidExpense}
          pendingExpense={pendingExpense}
          pendingCount={pendingCount}
        />

        {/* Destaque do Cartão de Crédito */}
        <CreditCardSpotlight
          creditCards={creditCardsInMonth}
          onPayCard={(card) => setPayingTransaction(card)}
        />

        {/* Grade principal: Lançamentos + Resumo por categoria */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 xl:col-span-8">
            <TransactionList
              transactions={monthTransactions}
              categories={categories}
              filter={filter}
              onFilterChange={setFilter}
              selectedCategoryId={selectedCategoryId}
              onClearCategoryFilter={() => setSelectedCategoryId(null)}
              onPayClick={(tx) => setPayingTransaction(tx)}
              onReopenStatus={handleReopenStatus}
              onEdit={(tx) => {
                setEditingTransaction(tx)
                setIsTxModalOpen(true)
              }}
              onDelete={handleDeleteTransaction}
            />
          </div>

          <div className="lg:sticky lg:top-20 lg:col-span-5 xl:col-span-4">
            <CategoryBreakdown
              transactions={monthTransactions}
              categories={categories}
              selectedCategoryId={selectedCategoryId}
              onSelectCategory={setSelectedCategoryId}
            />
          </div>
        </div>
      </main>

      {/* Modais */}
      <TransactionModal
        isOpen={isTxModalOpen}
        monthKey={monthKey}
        categories={categories}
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

      {authSession && (
        <>
          <AdminUsersModal
            isOpen={isAdminModalOpen}
            session={authSession}
            onClose={() => setIsAdminModalOpen(false)}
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

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xl ring-1 ring-white/10 dark:bg-teal-600">
          {toast}
        </div>
      )}
    </div>
  )
}
