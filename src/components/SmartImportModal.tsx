import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  KeyRound,
  Landmark,
  Link2,
  LayoutDashboard,
  Loader2,
  RefreshCw,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  extractTransactionsFromDocument,
  isAiAvailable,
  refineCategoriesWithGemini,
  type StatementMeta,
} from '../services/geminiService'
import {
  describeConnection,
  fetchAllCheckingAsImport,
  fetchBankAccounts,
  fetchBankTransactionsAsImport,
  isCreditCardAccount,
  type BankAccount,
  type BankConnection,
} from '../services/bankSyncService'
import {
  applyCategoryRules,
  descriptionKey,
  parseCsvContent,
  parseOfxContent,
  type ParsedImportItem,
} from '../services/importParser'
import { matchPlanned, type PlannedMatchConfirm } from '../logic/matchPlanned'
import type { Category, CategoryRule, CreditCardItem, Transaction } from '../types/finance'
import { formatCurrency, formatMonthLabel } from '../utils/format'

export type ImportDestination = 'monthly' | 'credit_card'

interface ReviewRow extends ParsedImportItem {
  selected: boolean
  isPossibleDuplicate: boolean
  /** Categoria sugerida antes de você mexer: se mudar, o app aprende a regra. */
  originalCategoryId: string
  /** O app sugeriu "Transferência": se você desmarcar, fica salvo como lançamento normal. */
  suggestedTransfer: boolean
  /** Previsto ("a pagar"/"a receber") que este lançamento confirma: vira pago, sem criar outro. */
  plannedId?: string
  /** Previsto com valor diferente que parece ser este lançamento: só casa se você confirmar. */
  suggestedPlannedId?: string
}

interface SmartImportModalProps {
  isOpen: boolean
  monthKey: string
  defaultDestination: ImportDestination
  categories: Category[]
  existingTransactions: Transaction[]
  existingCardItems: CreditCardItem[]
  categoryRules: CategoryRule[]
  /** Abre já sincronizando as contas correntes do banco (botão do Painel). */
  autoSyncBank?: boolean
  /** Lançamentos novos que a sincronização automática já buscou: abre direto na revisão. */
  pendingBankItems?: ParsedImportItem[] | null
  /** Ids do banco que passaram pela revisão (importados ou desmarcados): saem da fila. */
  onBankItemsReviewed?: (externalIds: string[]) => void
  /** Contas que acabaram de vir do banco (o Painel usa o saldo da conta corrente). */
  onBankAccountsLoaded?: (accounts: BankAccount[]) => void
  /** Data (YYYY-MM-DD) da última sincronização do banco neste aparelho. */
  bankLastSync: string | null
  onBankConnected: () => void
  onBankSynced: (isoDate: string) => void
  onLearnCategories: (rules: CategoryRule[]) => void
  onClose: () => void
  onOpenSettings: () => void
  /** matches: previstos confirmados pelo banco (viram pagos/recebidos em vez de duplicar). */
  onImportMonthly: (
    items: Omit<Transaction, 'id' | 'createdAt'>[],
    matches?: PlannedMatchConfirm[],
  ) => void
  onImportCardStatement: (
    items: Omit<CreditCardItem, 'id' | 'createdAt'>[],
    targetMonthKey: string,
    updatePanelTotal: boolean,
    statementMeta: StatementMeta | null,
  ) => void
}

function monthRange(monthKey: string): { from: string; to: string } {
  const [y, m] = monthKey.split('-').map(Number)
  const last = new Date(y, m, 0).getDate()
  const toIso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const today = toIso(new Date())
  const from = `${monthKey}-01`
  const monthEnd = `${monthKey}-${String(last).padStart(2, '0')}`
  if (from > today) {
    // Mês inteiro no futuro: busca os últimos 30 dias até hoje
    const start = new Date()
    start.setDate(start.getDate() - 30)
    return { from: toIso(start), to: today }
  }
  return { from, to: monthEnd < today ? monthEnd : today }
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return ''
  return iso.slice(0, 10).split('-').reverse().join('/')
}

function checkPossibleDuplicate(
  item: ParsedImportItem,
  existing: Transaction[],
): boolean {
  const itemMonth = item.date.slice(0, 7)
  const normDesc = item.description.toLowerCase().trim()

  return existing.some((ex) => {
    const sameAmount = Math.abs(ex.amount - item.amount) < 0.02
    if (!sameAmount) return false
    if (ex.date === item.date) return true
    const sameMonth = ex.date.slice(0, 7) === itemMonth
    const exDesc = ex.description.toLowerCase().trim()
    return sameMonth && (exDesc.includes(normDesc.slice(0, 8)) || normDesc.includes(exDesc.slice(0, 8)))
  })
}

export function SmartImportModal({
  isOpen,
  monthKey,
  defaultDestination,
  categories,
  existingTransactions,
  existingCardItems,
  categoryRules,
  autoSyncBank = false,
  pendingBankItems = null,
  onBankItemsReviewed,
  onBankAccountsLoaded,
  bankLastSync,
  onBankConnected,
  onBankSynced,
  onLearnCategories,
  onClose,
  onOpenSettings,
  onImportMonthly,
  onImportCardStatement,
}: SmartImportModalProps) {
  const [destination, setDestination] = useState<ImportDestination>(defaultDestination)
  const [updatePanelTotal, setUpdatePanelTotal] = useState(true)
  const [detectedMeta, setDetectedMeta] = useState<StatementMeta | null>(null)
  const [rows, setRows] = useState<ReviewRow[]>([])
  const [loading, setLoading] = useState(false)
  const [loadingMsg, setLoadingMsg] = useState('')
  const [error, setError] = useState('')
  const [infoMessage, setInfoMessage] = useState('')
  const [sourceName, setSourceName] = useState('')
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([])
  const [bankConnections, setBankConnections] = useState<BankConnection[]>([])
  const [bankAccountId, setBankAccountId] = useState('')
  const [bankFrom, setBankFrom] = useState('')
  const [bankTo, setBankTo] = useState('')
  const [bankLoading, setBankLoading] = useState(false)
  const [syncMode, setSyncMode] = useState(false)
  const [skippedCount, setSkippedCount] = useState(0)
  const autoSyncStartedRef = useRef(false)

  useEffect(() => {
    if (isOpen) {
      setDestination(defaultDestination)
      setUpdatePanelTotal(true)
      const range = monthRange(monthKey)
      setBankFrom(range.from)
      setBankTo(range.to)
    }
  }, [isOpen, defaultDestination, monthKey])


  // Botão "Sincronizar BB" do Painel: abre e já busca.
  useEffect(() => {
    if (!isOpen) {
      autoSyncStartedRef.current = false
      return
    }
    if (autoSyncBank && !autoSyncStartedRef.current) {
      autoSyncStartedRef.current = true
      void handleSyncBank()
    } else if (!autoSyncBank && pendingBankItems && pendingBankItems.length > 0 && !autoSyncStartedRef.current) {
      // Aviso "N lançamentos novos do BB": a busca já foi feita, só revisar.
      autoSyncStartedRef.current = true
      showPendingBankItems(pendingBankItems)
    }
  }, [isOpen, autoSyncBank]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!isOpen) return null

  const hasApiKey = isAiAvailable()
  const selectedRows = rows.filter((r) => r.selected)
  const plannedById = new Map(existingTransactions.map((t) => [t.id, t]))
  const matchedCount = selectedRows.filter((r) => r.plannedId && !r.isTransfer).length
  const hasSummaryMeta = Boolean(
    destination === 'credit_card' &&
      detectedMeta &&
      (detectedMeta.invoiceTotal ||
        detectedMeta.overdueAmount ||
        detectedMeta.singlePurchasesTotal ||
        detectedMeta.installmentPurchasesTotal ||
        detectedMeta.installmentInvoicesTotal ||
        detectedMeta.nextInvoicesTotal),
  )
  const canConfirm = selectedRows.length > 0 || hasSummaryMeta
  const hasExtractedResult = rows.length > 0 || hasSummaryMeta

  async function processFile(file: File) {
    setLoading(true)
    setError('')
    setInfoMessage('')
    setSourceName(file.name)
    setRows([])
    setDetectedMeta(null)

    try {
      const lowerName = file.name.toLowerCase()
      const isOfx = lowerName.endsWith('.ofx')
      const isCsv = lowerName.endsWith('.csv') || lowerName.endsWith('.txt')
      const isPdfOrImage =
        lowerName.endsWith('.pdf') ||
        file.type === 'application/pdf' ||
        file.type.startsWith('image/')

      let parsed: ParsedImportItem[] = []
      let extractedMeta: StatementMeta | null = null

      if (isOfx) {
        setLoadingMsg('Lendo arquivo OFX bancário...')
        const text = await file.text()
        parsed = parseOfxContent(text, categories)
        if (parsed.length > 0 && hasApiKey) {
          setLoadingMsg('Refinando categorias com Gemini IA...')
          parsed = await refineCategoriesWithGemini(parsed, categories)
        }
        parsed = applyCategoryRules(parsed, categoryRules, categories)
      } else if (isCsv) {
        setLoadingMsg('Lendo planilha CSV...')
        const text = await file.text()
        parsed = parseCsvContent(text, categories)
        if (parsed.length > 0 && hasApiKey) {
          setLoadingMsg('Refinando categorias com Gemini IA...')
          parsed = await refineCategoriesWithGemini(parsed, categories)
        }
        parsed = applyCategoryRules(parsed, categoryRules, categories)
      } else if (isPdfOrImage) {
        if (!hasApiKey) {
          throw new Error(
            'Para ler PDF de fatura/extrato ou foto de boleto, entre com sua conta para usar a IA.',
          )
        }
        setLoadingMsg(
          lowerName.endsWith('.pdf')
            ? 'Extraindo lançamentos do PDF com Gemini IA...'
            : 'Lendo boleto/comprovante com Gemini IA...',
        )
        const extracted = await extractTransactionsFromDocument(
          file,
          categories,
          destination === 'credit_card',
        )
        parsed = applyCategoryRules(extracted.items, categoryRules, categories)
        if (extracted.statementMeta) {
          extractedMeta = extracted.statementMeta
          setDetectedMeta(extracted.statementMeta)
        }
      } else {
        throw new Error(
          'Formato não suportado. Envie um arquivo .OFX, .CSV, .PDF ou imagem (PNG/JPG).',
        )
      }

      showParsedRows(parsed, extractedMeta)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao processar arquivo.')
    } finally {
      setLoading(false)
      setLoadingMsg('')
    }
  }

  /** Monta a tela de revisão (marca possíveis duplicados) para arquivo ou banco. */
  function showParsedRows(
    parsed: ParsedImportItem[],
    extractedMeta: StatementMeta | null,
    emptyMessage = 'Nenhum lançamento financeiro foi encontrado neste arquivo. Verifique se o documento contém valores e datas legíveis.',
    destOverride?: ImportDestination,
  ) {
    const dest = destOverride ?? destination
    // Lançamentos que vieram do banco e já foram importados antes (mesmo id) nem aparecem.
    const knownIds = new Set<string>()
    for (const t of existingTransactions) if (t.externalId) knownIds.add(t.externalId)
    for (const c of existingCardItems) if (c.externalId) knownIds.add(c.externalId)
    const fresh = parsed.filter((item) => !(item.externalId && knownIds.has(item.externalId)))
    const skipped = parsed.length - fresh.length
    setSkippedCount(skipped)
    parsed = fresh

    const hasOpenSummary = Boolean(
      dest === 'credit_card' && extractedMeta?.invoiceTotal,
    )
    if (parsed.length === 0 && !hasOpenSummary) {
      if (skipped > 0) {
        setRows([])
        setInfoMessage(
          `Dados atualizados no sistema! Todos os ${skipped} lançamentos deste período já estão sincronizados.`,
        )
        return
      }
      throw new Error(emptyMessage)
    }

    const isOpenPreview = Boolean(dest === 'credit_card' && extractedMeta?.isOpenInvoice)
    // Previstos lançados à mão que o banco confirma: casam em vez de duplicar.
    const planned =
      dest === 'monthly' ? matchPlanned(parsed, existingTransactions) : { exact: new Map(), suggestions: new Map() }
    const reviewRows: ReviewRow[] = parsed.map((item, index) => {
      const plannedId: string | undefined = planned.exact.get(index)
      if (plannedId) {
        return {
          ...item,
          originalCategoryId: item.categoryId,
          suggestedTransfer: Boolean(item.isTransfer),
          isPossibleDuplicate: false,
          plannedId,
          selected: true,
        }
      }
      const dup =
        dest === 'credit_card'
          ? existingCardItems.some(
              (ex) =>
                ex.monthKey === monthKey &&
                Math.abs(ex.amount - item.amount) < 0.02 &&
                ex.date === item.date,
            )
          : checkPossibleDuplicate(item, existingTransactions)
      return {
        ...item,
        originalCategoryId: item.categoryId,
        suggestedTransfer: Boolean(item.isTransfer),
        isPossibleDuplicate: dup,
        suggestedPlannedId: planned.suggestions.get(index),
        // Em print de fatura aberta, os poucos itens visíveis vêm desmarcados para importar só o resumo oficial por padrão
        selected: isOpenPreview ? false : !dup,
      }
    })
    setRows(reviewRows)
  }

  /** Troca o destino e sugere a conta do tipo certo (cartão x conta corrente). */
  function changeDestination(next: ImportDestination) {
    setDestination(next)
    const wantCard = next === 'credit_card'
    const current = bankAccounts.find((a) => a.id === bankAccountId)
    if (current && isCreditCardAccount(current) === wantCard) return
    const match = bankAccounts.find((a) => isCreditCardAccount(a) === wantCard)
    if (match) setBankAccountId(match.id)
  }

  /** Sincroniza todas as contas correntes desde a última vez (ou últimos 30 dias). */
  async function handleSyncBank() {
    setLoading(true)
    setError('')
    setInfoMessage('')
    setRows([])
    setDetectedMeta(null)
    setSyncMode(true)
    setDestination('monthly')
    setSourceName('Banco do Brasil · sincronização')
    try {
      setLoadingMsg('Buscando as contas no banco...')
      const { items, accounts } = await fetchBankAccounts()
      setBankConnections(items)
      setBankAccounts(accounts)
      onBankAccountsLoaded?.(accounts)
      onBankConnected()
      const today = new Date()
      const toIso = (d: Date) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const start = new Date(today)
      if (bankLastSync) {
        // Volta 3 dias para pegar lançamentos que o banco demorou a mostrar.
        const [y, m, d] = bankLastSync.split('-').map(Number)
        start.setFullYear(y, m - 1, d - 3)
      } else {
        start.setDate(start.getDate() - 30)
      }
      setLoadingMsg('Buscando lançamentos novos...')
      const { items: found, failedAccounts } = await fetchAllCheckingAsImport(
        accounts,
        toIso(start),
        toIso(today),
        categories,
      )
      let parsed = found
      if (parsed.length > 0 && hasApiKey) {
        setLoadingMsg('Refinando categorias com Gemini IA...')
        try {
          parsed = await refineCategoriesWithGemini(parsed, categories)
        } catch {
          // Sem IA, fica a categoria por palavra-chave.
        }
      }
      parsed = applyCategoryRules(parsed, categoryRules, categories)
      showParsedRows(
        parsed,
        null,
        `Nenhum lançamento novo desde ${formatShortDate(toIso(start))}.`,
        'monthly',
      )
      if (failedAccounts.length > 0) {
        setError(`Não consegui ler: ${failedAccounts.join(', ')}. As outras contas foram buscadas.`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao sincronizar com o banco.')
    } finally {
      setLoading(false)
      setLoadingMsg('')
    }
  }

  /** Abre a revisão com a fila da sincronização automática (sem nova busca). */
  function showPendingBankItems(items: ParsedImportItem[]) {
    setError('')
    setInfoMessage('')
    setRows([])
    setDetectedMeta(null)
    setSyncMode(true)
    setDestination('monthly')
    setSourceName('Banco do Brasil · lançamentos novos')
    try {
      // Regras aprendidas depois da busca também valem.
      showParsedRows(
        applyCategoryRules(items, categoryRules, categories),
        null,
        'Nenhum lançamento novo para revisar.',
        'monthly',
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nada para revisar.')
    }
  }

  async function handleLoadBankAccounts() {
    setBankLoading(true)
    setError('')
    setInfoMessage('')
    try {
      const { items, accounts } = await fetchBankAccounts()
      setBankConnections(items)
      setBankAccounts(accounts)
      onBankAccountsLoaded?.(accounts)
      if (accounts.length > 0) onBankConnected()
      if (accounts.length === 0) {
        setError(
          `Nenhuma conta encontrada nas conexões liberadas no Meu Pluggy. ${items
            .map(describeConnection)
            .join(' | ')}`,
        )
        return
      }
      const wantCard = destination === 'credit_card'
      setBankAccountId(
        (accounts.find((a) => isCreditCardAccount(a) === wantCard) ?? accounts[0]).id,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao buscar as contas do banco.')
    } finally {
      setBankLoading(false)
    }
  }

  async function handleFetchBankTransactions() {
    const account = bankAccounts.find((a) => a.id === bankAccountId)
    if (!account) return
    if (!bankFrom || !bankTo || bankFrom > bankTo) {
      setError('Escolha um período válido.')
      return
    }
    setLoading(true)
    setError('')
    setInfoMessage('')
    setRows([])
    setDetectedMeta(null)
    setSourceName(`${account.name}${account.number ? ` (${account.number})` : ''} · Meu Pluggy`)
    try {
      setLoadingMsg('Buscando lançamentos no banco via Open Finance...')
      let parsed = await fetchBankTransactionsAsImport(account, bankFrom, bankTo, categories)
      if (parsed.length > 0 && hasApiKey) {
        setLoadingMsg('Refinando categorias com Gemini IA...')
        try {
          parsed = await refineCategoriesWithGemini(parsed, categories)
        } catch {
          // Sem IA, fica a categoria automática por palavra-chave.
        }
      }
      showParsedRows(parsed, null, 'Nenhum lançamento nesta conta para o período escolhido.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao buscar lançamentos do banco.')
    } finally {
      setLoading(false)
      setLoadingMsg('')
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) processFile(file)
    e.target.value = ''
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) processFile(file)
  }

  function updateRow(tempId: string, patch: Partial<ReviewRow>) {
    setRows((prev) => prev.map((r) => (r.tempId === tempId ? { ...r, ...patch } : r)))
  }

  function handleConfirmImport() {
    if (!canConfirm) return

    if (destination === 'credit_card') {
      const effectiveMonthKey = detectedMeta?.dueDate
        ? detectedMeta.dueDate.slice(0, 7)
        : monthKey
      const effectiveCardName = detectedMeta?.cardName || 'Banco do Brasil'

      const cardPayload: Omit<CreditCardItem, 'id' | 'createdAt'>[] = selectedRows.map((r) => ({
        monthKey: effectiveMonthKey,
        cardName: effectiveCardName,
        description: r.description.trim() || 'Compra no cartão',
        amount: r.amount,
        date: r.date,
        categoryId: r.categoryId === 'exp-cartao' ? 'exp-outros' : r.categoryId,
        installment: r.installment,
        externalId: r.externalId,
      }))
      onImportCardStatement(cardPayload, effectiveMonthKey, updatePanelTotal, detectedMeta)
    } else {
      const matches: PlannedMatchConfirm[] = selectedRows
        .filter((r) => r.plannedId && !r.isTransfer)
        .map((r) => ({
          plannedId: r.plannedId as string,
          externalId: r.externalId,
          paidAt: r.date,
          amount: r.amount,
        }))
      const payload: Omit<Transaction, 'id' | 'createdAt'>[] = selectedRows
        .filter((r) => !(r.plannedId && !r.isTransfer))
        .map((r) => ({
        type: r.type,
        amount: r.amount,
        description: r.description.trim() || 'Lançamento importado',
        categoryId: r.categoryId,
        date: r.date,
        status: r.status,
        paidAt: r.status === 'paid' ? r.date : undefined,
        isFixed: false,
        isCreditCard: false,
        externalId: r.externalId,
        // true = não soma nos totais; false = você desmarcou a sugestão (vale mais que a regra).
        isTransfer: r.isTransfer ? true : r.suggestedTransfer ? false : undefined,
      }))
      onImportMonthly(payload, matches)
    }

    // Aprende: onde você trocou a categoria sugerida, a próxima descrição parecida já vem certa.
    const nowIso = new Date().toISOString()
    const learned = new Map<string, CategoryRule>()
    for (const r of selectedRows) {
      if (r.categoryId === r.originalCategoryId) continue
      const key = descriptionKey(r.description)
      if (key) learned.set(key, { id: key, categoryId: r.categoryId, updatedAt: nowIso })
    }
    if (learned.size > 0) onLearnCategories([...learned.values()])

    if (syncMode) {
      onBankItemsReviewed?.(rows.map((r) => r.externalId ?? '').filter(Boolean))
      const d = new Date()
      onBankSynced(
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      )
    }

    setRows([])
    setSourceName('')
    setSyncMode(false)
    setSkippedCount(0)
    onClose()
  }

  function handleResetAndClose() {
    setRows([])
    setError('')
    setInfoMessage('')
    setSourceName('')
    setSyncMode(false)
    setSkippedCount(0)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={handleResetAndClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-4xl flex-col rounded-t-2xl bg-white shadow-2xl dark:border dark:border-slate-800 dark:bg-[#0d1424] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Importador Inteligente (Extrato, Fatura e Boletos)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Envie .OFX, .CSV, .PDF do banco ou foto de boleto — revise e importe com 1 clique
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Corpo */}
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {/* Seletor de destino: Fatura do Cartão vs. Lançamentos do Mês */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => changeDestination('credit_card')}
              className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                destination === 'credit_card'
                  ? 'border-blue-500 bg-blue-500/10 ring-1 ring-blue-500/30'
                  : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-slate-800 dark:bg-[#070c18]'
              }`}
            >
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
                <CreditCard className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Fatura do Cartão ({formatMonthLabel(monthKey)})
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Detalha as compras na tela separada do cartão, sem duplicar no Painel
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => changeDestination('monthly')}
              className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                destination === 'monthly'
                  ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/30'
                  : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-slate-800 dark:bg-[#070c18]'
              }`}
            >
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
                <LayoutDashboard className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Lançamentos do Mês (Conta / Boletos)
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Adiciona direto nas despesas e ganhos mensais do Painel
                </p>
              </div>
            </button>
          </div>

          {destination === 'credit_card' && (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-[#070c18] dark:text-slate-300">
              <input
                type="checkbox"
                checked={updatePanelTotal}
                onChange={(e) => setUpdatePanelTotal(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              Atualizar automaticamente o valor total da fatura do Banco do Brasil no Painel principal
            </label>
          )}

          {/* IA indisponível (sem login) */}
          {!hasApiKey && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300">
              <span>
                <strong>OFX e CSV</strong> já funcionam sem IA. Para ler{' '}
                <strong>PDFs de fatura</strong> e <strong>fotos de boletos</strong>, entre com sua
                conta.
              </span>
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Configurações de IA
              </button>
            </div>
          )}

          {/* Banco do Brasil via Meu Pluggy (Open Finance) */}
          {hasApiKey && !hasExtractedResult && !loading && (
            <div className="rounded-2xl border border-amber-400/40 bg-gradient-to-br from-amber-50 to-yellow-50 p-4 dark:border-amber-500/30 dark:from-[#1a1608] dark:to-[#141005]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-yellow-400 text-blue-900">
                    <Landmark className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      Puxar direto do Banco do Brasil (Open Finance)
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      Via Meu Pluggy, gratuito para as suas próprias contas. Você revisa antes de importar.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLoadBankAccounts}
                  disabled={bankLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-600 disabled:opacity-60"
                >
                  {bankLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  {bankAccounts.length > 0 ? 'Atualizar contas' : 'Conectar contas'}
                </button>
              </div>

              {bankConnections.map((c) => {
                const expired = c.status === 'LOGIN_ERROR' || c.status === 'OUTDATED'
                return (
                  <p
                    key={c.id}
                    className={`mt-2 text-[11px] ${expired ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-slate-600 dark:text-slate-400'}`}
                  >
                    {c.connectorName}
                    {c.lastUpdatedAt ? ` · dados atualizados em ${formatShortDate(c.lastUpdatedAt)}` : ''}
                    {c.consentExpiresAt ? ` · autorização até ${formatShortDate(c.consentExpiresAt)}` : ''}
                    {expired ? ' · autorização vencida ou com erro: renove no Meu Pluggy' : ''}
                  </p>
                )
              })}

              {bankAccounts.length > 0 && (
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <select
                    value={bankAccountId}
                    onChange={(e) => setBankAccountId(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 sm:col-span-5 dark:border-slate-700 dark:bg-[#0d1424] dark:text-slate-200"
                  >
                    {bankAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {isCreditCardAccount(a) ? 'Cartão' : 'Conta'} · {a.name}
                        {a.number ? ` (${a.number})` : ''} · {formatCurrency(a.balance)}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={bankFrom}
                    onChange={(e) => setBankFrom(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 sm:col-span-2 dark:border-slate-700 dark:bg-[#0d1424] dark:text-slate-200"
                  />
                  <input
                    type="date"
                    value={bankTo}
                    onChange={(e) => setBankTo(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 sm:col-span-2 dark:border-slate-700 dark:bg-[#0d1424] dark:text-slate-200"
                  />
                  <button
                    type="button"
                    onClick={handleFetchBankTransactions}
                    disabled={!bankAccountId}
                    className="rounded-lg bg-yellow-400 px-3 py-1.5 text-xs font-bold text-blue-900 hover:bg-yellow-300 disabled:opacity-60 sm:col-span-3"
                  >
                    Buscar lançamentos
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Área de upload */}
          {!hasExtractedResult && !loading && (
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setIsDragging(true)
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition ${
                isDragging
                  ? 'border-blue-500 bg-blue-500/15'
                  : 'border-slate-300 bg-slate-50/70 hover:border-blue-400 hover:bg-blue-50/60 dark:border-slate-700 dark:bg-[#070c18] dark:hover:border-blue-500/60 dark:hover:bg-[#0f1b33]'
              }`}
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-500/15 text-blue-500">
                <UploadCloud className="h-7 w-7" />
              </span>
              <p className="mt-4 text-sm font-bold text-slate-900 dark:text-white">
                Arraste o arquivo aqui ou clique para escolher
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Compatível com Banco do Brasil, Nubank, Itaú, Bradesco, Caixa e outros
              </p>

              <div className="mt-5 flex flex-wrap justify-center gap-2 text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-emerald-600 dark:text-emerald-400">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  OFX / CSV
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-3 py-1 text-indigo-600 dark:text-indigo-400">
                  <FileText className="h-3.5 w-3.5" />
                  PDF Fatura / Extrato (IA)
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-3 py-1 text-violet-600 dark:text-violet-400">
                  <ImageIcon className="h-3.5 w-3.5" />
                  Foto de Boleto (IA)
                </span>
              </div>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".ofx,.csv,.txt,.pdf,image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          {/* Loading */}
          {loading && (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
              <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                {loadingMsg || 'Processando documento...'}
              </p>
              <p className="mt-1 text-xs text-slate-400">{sourceName}</p>
            </div>
          )}

          {infoMessage && (
            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500 dark:text-emerald-400" />
              <span>{infoMessage}</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-500">
              {error}
            </div>
          )}

          {/* Resumo automático do cabeçalho da fatura (aberta ou fechada) detectado pela IA */}
          {destination === 'credit_card' && detectedMeta && hasExtractedResult && (
            <div
              className={`rounded-xl border px-4 py-3.5 text-xs ${
                detectedMeta.isOpenInvoice
                  ? 'border-sky-500/35 bg-sky-500/10 text-sky-900 dark:text-sky-100'
                  : 'border-teal-500/30 bg-teal-500/10 text-teal-800 dark:text-teal-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold">
                  {detectedMeta.isOpenInvoice
                    ? 'Prévia de fatura aberta detectada pela IA: '
                    : 'Fatura fechada detectada pela IA: '}
                  {detectedMeta.cardName || 'Banco do Brasil'}
                  {detectedMeta.cardBrand ? ` (${detectedMeta.cardBrand})` : ''}
                </p>
                {detectedMeta.dueDate && (
                  <span className="rounded-full bg-white/60 px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 dark:bg-slate-900/60 dark:text-sky-200">
                    Vencimento: {detectedMeta.dueDate.split('-').reverse().join('/')} (
                    {formatMonthLabel(detectedMeta.dueDate.slice(0, 7))})
                  </span>
                )}
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {detectedMeta.invoiceTotal != null && (
                  <div className="rounded-lg bg-white/70 px-2.5 py-1.5 dark:bg-slate-900/50">
                    <p className="text-[10px] opacity-75">Total da fatura</p>
                    <p className="font-bold tabular-nums">{formatCurrency(detectedMeta.invoiceTotal)}</p>
                  </div>
                )}
                {detectedMeta.overdueAmount != null && (
                  <div className="rounded-lg bg-white/70 px-2.5 py-1.5 dark:bg-slate-900/50">
                    <p className="text-[10px] opacity-75">Fatura atrasada</p>
                    <p className="font-bold tabular-nums text-amber-600 dark:text-amber-300">
                      {formatCurrency(detectedMeta.overdueAmount)}
                    </p>
                  </div>
                )}
                {detectedMeta.singlePurchasesTotal != null && (
                  <div className="rounded-lg bg-white/70 px-2.5 py-1.5 dark:bg-slate-900/50">
                    <p className="text-[10px] opacity-75">Compras à vista</p>
                    <p className="font-bold tabular-nums">
                      {formatCurrency(detectedMeta.singlePurchasesTotal)}
                    </p>
                  </div>
                )}
                {detectedMeta.installmentPurchasesTotal != null && (
                  <div className="rounded-lg bg-white/70 px-2.5 py-1.5 dark:bg-slate-900/50">
                    <p className="text-[10px] opacity-75">Compras parceladas</p>
                    <p className="font-bold tabular-nums">
                      {formatCurrency(detectedMeta.installmentPurchasesTotal)}
                    </p>
                  </div>
                )}
                {detectedMeta.installmentInvoicesTotal != null && (
                  <div className="rounded-lg bg-white/70 px-2.5 py-1.5 dark:bg-slate-900/50">
                    <p className="text-[10px] opacity-75">Faturas parceladas</p>
                    <p className="font-bold tabular-nums">
                      {formatCurrency(detectedMeta.installmentInvoicesTotal)}
                    </p>
                  </div>
                )}
                {detectedMeta.creditsAndPayments != null && (
                  <div className="rounded-lg bg-white/70 px-2.5 py-1.5 dark:bg-slate-900/50">
                    <p className="text-[10px] opacity-75">Créditos e pagamentos</p>
                    <p className="font-bold tabular-nums text-emerald-600 dark:text-emerald-300">
                      {formatCurrency(detectedMeta.creditsAndPayments)}
                    </p>
                  </div>
                )}
                {detectedMeta.nextInvoicesTotal != null && (
                  <div className="rounded-lg bg-white/70 px-2.5 py-1.5 dark:bg-slate-900/50">
                    <p className="text-[10px] opacity-75">Próximas faturas</p>
                    <p className="font-bold tabular-nums">
                      {formatCurrency(detectedMeta.nextInvoicesTotal)}
                    </p>
                  </div>
                )}
                {detectedMeta.bestPurchaseDay && (
                  <div className="rounded-lg bg-white/70 px-2.5 py-1.5 dark:bg-slate-900/50">
                    <p className="text-[10px] opacity-75">Melhor dia de compra</p>
                    <p className="font-bold tabular-nums">
                      {detectedMeta.bestPurchaseDay.split('-').reverse().join('/')}
                    </p>
                  </div>
                )}
              </div>

              {detectedMeta.isOpenInvoice && rows.length > 0 && (
                <p className="mt-2 text-[11px] opacity-85">
                  Os {rows.length} itens parciais visíveis no print vêm desmarcados por padrão para
                  salvar apenas o resumo oficial sem poluir a lista. Marque abaixo se quiser incluí-los.
                </p>
              )}
            </div>
          )}

          {/* Tabela de revisão */}
          {rows.length > 0 && !loading && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {rows.length} {rows.length === 1 ? 'lançamento encontrado' : 'lançamentos encontrados'} em{' '}
                    <span className="text-blue-500">{sourceName}</span>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Revise as categorias e desmarque o que não quiser importar. Possíveis duplicados
                    já vêm desmarcados. Se você trocar uma categoria, o app lembra para as próximas.
                    {destination === 'monthly' &&
                      ' Aplicações, resgates, pagamento de fatura e transferências entre suas contas vêm marcados como Transferência e não somam nos ganhos e gastos.'}
                  </p>
                  {matchedCount > 0 && (
                    <p className="mt-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      {matchedCount} {matchedCount === 1 ? 'lançamento confirma um previsto seu' : 'lançamentos confirmam previstos seus'}: o previsto vira pago/recebido, sem duplicar.
                    </p>
                  )}
                  {skippedCount > 0 && (
                    <p className="mt-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      {skippedCount} {skippedCount === 1 ? 'lançamento já importado foi ignorado' : 'lançamentos já importados foram ignorados'}.
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Trocar arquivo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const allSelected = rows.every((r) => r.selected)
                      setRows((prev) => prev.map((r) => ({ ...r, selected: !allSelected })))
                    }}
                    className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {rows.every((r) => r.selected) ? 'Desmarcar todos' : 'Marcar todos'}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {rows.map((row) => {
                  const typeCategories = categories.filter((c) => c.type === row.type && c.active)
                  return (
                    <div
                      key={row.tempId}
                      className={`grid grid-cols-1 items-center gap-2.5 rounded-xl border p-3 transition md:grid-cols-12 ${
                        row.selected
                          ? 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-[#090f1d]'
                          : 'border-slate-200/50 bg-slate-50/30 opacity-55 dark:border-slate-800/50 dark:bg-[#070c18]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 md:col-span-4">
                        <input
                          type="checkbox"
                          checked={row.selected}
                          onChange={(e) => updateRow(row.tempId, { selected: e.target.checked })}
                          className="h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600"
                        />
                        <div className="min-w-0 flex-1">
                          <input
                            type="text"
                            value={row.description}
                            onChange={(e) =>
                              updateRow(row.tempId, { description: e.target.value })
                            }
                            className="w-full rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 text-xs font-semibold text-slate-900 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:outline-none dark:text-white dark:hover:border-slate-700 dark:focus:bg-[#0d1424]"
                          />
                          {row.isPossibleDuplicate && (
                            <span className="mt-0.5 inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                              <AlertTriangle className="h-3 w-3" />
                              Possível duplicado
                            </span>
                          )}
                          {row.plannedId && !row.isTransfer && (
                            <span
                              title="Este lançamento do banco confirma o que você tinha previsto: o previsto vira pago/recebido com a data e o valor do banco, sem criar outro lançamento."
                              className="mt-0.5 mr-1 inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                            >
                              <Link2 className="h-3 w-3" />
                              Casa com previsto: {plannedById.get(row.plannedId)?.description ?? '—'}
                              <button
                                type="button"
                                onClick={() => updateRow(row.tempId, { plannedId: undefined })}
                                title="Não casar: importar como lançamento novo"
                                className="ml-0.5 rounded px-0.5 hover:bg-emerald-500/20"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          )}
                          {!row.plannedId && row.suggestedPlannedId && !row.isTransfer && (
                            <span className="mt-0.5 mr-1 inline-flex flex-wrap items-center gap-1 rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                              <Link2 className="h-3 w-3" />
                              Sugestão: casar com {plannedById.get(row.suggestedPlannedId)?.description ?? '—'} (
                              {formatCurrency(plannedById.get(row.suggestedPlannedId)?.amount ?? 0)})
                              <button
                                type="button"
                                onClick={() =>
                                  updateRow(row.tempId, {
                                    plannedId: row.suggestedPlannedId,
                                    suggestedPlannedId: undefined,
                                    isPossibleDuplicate: false,
                                    selected: true,
                                  })
                                }
                                className="rounded bg-violet-600 px-1.5 py-px text-white hover:bg-violet-700"
                              >
                                Casar
                              </button>
                              <button
                                type="button"
                                onClick={() => updateRow(row.tempId, { suggestedPlannedId: undefined })}
                                className="rounded px-1 hover:bg-violet-500/20"
                              >
                                Ignorar
                              </button>
                            </span>
                          )}
                          {destination === 'monthly' && (
                            <button
                              type="button"
                              onClick={() => updateRow(row.tempId, { isTransfer: !row.isTransfer })}
                              title={
                                row.isTransfer
                                  ? 'Transferência/investimento: aparece na lista, mas não soma em ganhos e gastos. Clique para contar normalmente.'
                                  : 'Clique se for transferência entre contas, aplicação, resgate ou pagamento de fatura (não soma nos totais).'
                              }
                              className={`mt-0.5 ml-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                row.isTransfer
                                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                  : 'text-slate-400 hover:bg-slate-500/10 hover:text-slate-600 dark:hover:text-slate-300'
                              }`}
                            >
                              <ArrowLeftRight className="h-3 w-3" />
                              {row.isTransfer ? 'Transferência' : 'Marcar como transferência'}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="md:col-span-2">
                        <input
                          type="date"
                          value={row.date}
                          onChange={(e) => updateRow(row.tempId, { date: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 dark:border-slate-700 dark:bg-[#0d1424] dark:text-slate-200"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <select
                          value={row.categoryId}
                          onChange={(e) => updateRow(row.tempId, { categoryId: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 dark:border-slate-700 dark:bg-[#0d1424] dark:text-slate-200"
                        >
                          {typeCategories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="md:col-span-2">
                        <select
                          value={row.status}
                          onChange={(e) =>
                            updateRow(row.tempId, {
                              status: e.target.value as 'paid' | 'pending',
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 dark:border-slate-700 dark:bg-[#0d1424] dark:text-slate-200"
                        >
                          <option value="paid">Pago</option>
                          <option value="pending">Pendente</option>
                        </select>
                      </div>

                      <div className="flex items-center justify-end md:col-span-2">
                        <button
                          type="button"
                          onClick={() => {
                            const nextType = row.type === 'expense' ? 'income' : 'expense'
                            const firstCat =
                              categories.find((c) => c.type === nextType && c.active)?.id ??
                              row.categoryId
                            updateRow(row.tempId, { type: nextType, categoryId: firstCat })
                          }}
                          title="Clique para alternar entre Despesa e Ganho"
                          className={`text-sm font-bold ${
                            row.type === 'income'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {row.type === 'income' ? '+' : '-'} {formatCurrency(row.amount)}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* Rodapé */}
        {hasExtractedResult && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-6 py-4 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {hasSummaryMeta && selectedRows.length === 0 ? (
                <>
                  Resumo oficial da fatura:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {formatCurrency(detectedMeta?.invoiceTotal ?? 0)}
                  </strong>
                </>
              ) : (
                <>
                  <strong>{selectedRows.length}</strong> de {rows.length} selecionados · Total:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {formatCurrency(
                      hasSummaryMeta
                        ? (detectedMeta?.invoiceTotal ?? 0)
                        : selectedRows.reduce((s, r) => s + r.amount, 0),
                    )}
                  </strong>
                </>
              )}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetAndClose}
                className="rounded-xl px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!canConfirm}
                onClick={handleConfirmImport}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-500 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {hasSummaryMeta && selectedRows.length === 0
                  ? 'Importar resumo da fatura'
                  : hasSummaryMeta
                    ? `Importar resumo + ${selectedRows.length} ${selectedRows.length === 1 ? 'item' : 'itens'}`
                    : `Importar ${selectedRows.length} ${selectedRows.length === 1 ? 'lançamento' : 'lançamentos'}`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
