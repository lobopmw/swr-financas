import {
  ArrowUpDown,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Download,
  FileUp,
  Layers,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Trash2,
  TrendingUp,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { detectInstallment, projectFutureInstallments } from '../logic/installments'
import type { CardStatementSummary, Category, CreditCardItem, Transaction } from '../types/finance'
import {
  defaultDateForMonth,
  formatCurrency,
  formatMonthLabel,
  formatShortDate,
} from '../utils/format'
import { CategoryBreakdown } from './CategoryBreakdown'

type PurchaseFilter = 'all' | 'installments' | 'single'
type SortMode = 'date_desc' | 'amount_desc' | 'amount_asc' | 'name_asc'

interface CreditCardStatementViewProps {
  monthKey: string
  categories: Category[]
  cardTransaction: Transaction | null
  cardSummary?: CardStatementSummary | null
  items: CreditCardItem[]
  otherMonthsWithCardItems: { monthKey: string; count: number }[]
  showAddForm: boolean
  onToggleAddForm: () => void
  onCloseAddForm: () => void
  onOpenImportPdf: () => void
  onPayCard: (tx: Transaction) => void
  onSelectMonth: (monthKey: string) => void
  onAddCardItem: (item: Omit<CreditCardItem, 'id' | 'createdAt'>) => void
  onUpdateCardItemCategory: (id: string, categoryId: string) => void
  onDeleteCardItem: (id: string) => void
  onClearMonthCardItems: () => void
  onSyncTotalToMonthly: (newTotal: number) => void
}

export function CreditCardStatementView({
  monthKey,
  categories,
  cardTransaction,
  cardSummary,
  items,
  otherMonthsWithCardItems,
  showAddForm,
  onToggleAddForm,
  onCloseAddForm,
  onOpenImportPdf,
  onPayCard,
  onSelectMonth,
  onAddCardItem,
  onUpdateCardItemCategory,
  onDeleteCardItem,
  onClearMonthCardItems,
  onSyncTotalToMonthly,
}: CreditCardStatementViewProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null)
  const [purchaseFilter, setPurchaseFilter] = useState<PurchaseFilter>('all')
  const [sortMode, setSortMode] = useState<SortMode>('amount_desc')
  const [searchTerm, setSearchTerm] = useState('')

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense' && c.active && c.id !== 'exp-cartao'),
    [categories],
  )
  const categoryNameMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories],
  )

  const [newDesc, setNewDesc] = useState('')
  const [newAmount, setNewAmount] = useState('')
  const [newDate, setNewDate] = useState(() => defaultDateForMonth(monthKey))
  const [newCategoryId, setNewCategoryId] = useState(
    () => expenseCategories[0]?.id ?? 'exp-outros',
  )
  const [newInstallment, setNewInstallment] = useState('')

  const enrichedItems = useMemo(
    () =>
      items.map((item) => ({
        item,
        installmentInfo: detectInstallment(item),
      })),
    [items],
  )

  const futureInstallments = useMemo(
    () => projectFutureInstallments(monthKey, items, 12),
    [monthKey, items],
  )

  const stats = useMemo(() => {
    let total = 0
    let installmentTotal = 0
    let installmentCount = 0
    let singleTotal = 0
    let singleCount = 0
    let biggest: CreditCardItem | null = null

    for (const { item, installmentInfo } of enrichedItems) {
      total += item.amount
      if (installmentInfo) {
        installmentTotal += item.amount
        installmentCount += 1
      } else {
        singleTotal += item.amount
        singleCount += 1
      }
      if (!biggest || item.amount > biggest.amount) {
        biggest = item
      }
    }

    const avgTicket = enrichedItems.length > 0 ? total / enrichedItems.length : 0
    const installmentPct = total > 0 ? Math.round((installmentTotal / total) * 100) : 0

    return {
      total: Math.round(total * 100) / 100,
      installmentTotal: Math.round(installmentTotal * 100) / 100,
      installmentCount,
      installmentPct,
      singleTotal: Math.round(singleTotal * 100) / 100,
      singleCount,
      biggest,
      avgTicket,
    }
  }, [enrichedItems])

  const cardName = cardTransaction?.description || cardSummary?.cardName || 'Banco do Brasil'
  const panelTotal = cardTransaction?.amount ?? cardSummary?.invoiceTotal ?? 0
  const isOpenPreview = Boolean(cardSummary?.isOpenInvoice)
  const hasDifference =
    !isOpenPreview && items.length > 0 && Math.abs(stats.total - panelTotal) > 0.01

  const filteredItems = useMemo(() => {
    const list = enrichedItems.filter(({ item, installmentInfo }) => {
      if (selectedCategoryId && item.categoryId !== selectedCategoryId) return false
      if (purchaseFilter === 'installments' && !installmentInfo) return false
      if (purchaseFilter === 'single' && installmentInfo) return false
      if (searchTerm.trim()) {
        return item.description.toLowerCase().includes(searchTerm.trim().toLowerCase())
      }
      return true
    })

    return list.sort((a, b) => {
      if (sortMode === 'amount_desc') return b.item.amount - a.item.amount
      if (sortMode === 'amount_asc') return a.item.amount - b.item.amount
      if (sortMode === 'name_asc') return a.item.description.localeCompare(b.item.description)
      return b.item.date.localeCompare(a.item.date) || b.item.createdAt.localeCompare(a.item.createdAt)
    })
  }, [enrichedItems, selectedCategoryId, purchaseFilter, searchTerm, sortMode])

  const filteredSubtotal = useMemo(
    () => Math.round(filteredItems.reduce((s, e) => s + e.item.amount, 0) * 100) / 100,
    [filteredItems],
  )

  const itemsAsTransactions: Transaction[] = useMemo(
    () =>
      items.map((it) => ({
        id: it.id,
        type: 'expense',
        amount: it.amount,
        description: it.description,
        categoryId: it.categoryId,
        date: it.date,
        status: 'paid',
        isFixed: false,
        createdAt: it.createdAt,
      })),
    [items],
  )

  function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault()
    const parsed = Number(newAmount.replace(/\./g, '').replace(',', '.').trim())
    if (!newDesc.trim() || !Number.isFinite(parsed) || parsed <= 0) return

    onAddCardItem({
      monthKey,
      cardName,
      description: newDesc.trim(),
      amount: Math.round(parsed * 100) / 100,
      date: newDate,
      categoryId: newCategoryId,
      installment: newInstallment.trim() || undefined,
    })
    setNewDesc('')
    setNewAmount('')
    setNewInstallment('')
    onCloseAddForm()
  }

  function handleExportCsv() {
    const header = ['Data', 'Estabelecimento', 'Categoria', 'Parcela', 'Valor']
    const rows = filteredItems.map(({ item, installmentInfo }) => [
      item.date,
      `"${item.description.replace(/"/g, '""')}"`,
      categoryNameMap.get(item.categoryId) ?? 'Outros',
      installmentInfo ? installmentInfo.label : 'À vista',
      item.amount.toFixed(2).replace('.', ','),
    ])
    const csv = '\uFEFF' + [header.join(';'), ...rows.map((r) => r.join(';'))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `fatura-cartao-${monthKey}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-5">
      {/* Banner consolidado da Fatura */}
      <section className="rounded-2xl border border-blue-200/80 bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 p-5 text-white shadow-md dark:border-blue-500/25 sm:p-6">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-blue-200">
                <CreditCard className="h-3.5 w-3.5" />
                Detalhamento da Fatura
              </span>
              <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-extrabold text-blue-900">
                {cardTransaction?.cardBrand ?? 'VISA'}
              </span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-slate-200">
                {formatMonthLabel(monthKey)}
              </span>
              {cardTransaction && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    cardTransaction.status === 'paid'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : isOpenPreview
                        ? 'bg-sky-500/25 text-sky-200'
                        : 'bg-amber-500/20 text-amber-200'
                  }`}
                >
                  {cardTransaction.status === 'paid'
                    ? 'Fatura paga'
                    : isOpenPreview
                      ? 'Fatura aberta (prévia)'
                      : 'Em aberto'}
                </span>
              )}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-8">
              <div>
                <h2 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                  {cardName}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                  {(cardTransaction?.date || cardSummary?.dueDate) && (
                    <span>
                      Vencimento:{' '}
                      <strong className="text-white">
                        {(cardTransaction?.date || cardSummary?.dueDate || '')
                          .split('-')
                          .reverse()
                          .join('/')}
                      </strong>
                    </span>
                  )}
                  <span>
                    Itens detalhados ({items.length}):{' '}
                    <strong className="text-teal-300 tabular-nums">{formatCurrency(stats.total)}</strong>
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-white/15 bg-white/8 px-4 py-2.5 backdrop-blur-xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-200/90">
                  {cardTransaction?.status === 'paid'
                    ? 'Total pago da fatura'
                    : isOpenPreview
                      ? 'Total da fatura (prévia)'
                      : 'Total da fatura fechada'}
                </p>
                <p className="mt-0.5 text-3xl font-extrabold tracking-tight text-white tabular-nums sm:text-4xl">
                  {formatCurrency(panelTotal > 0 ? panelTotal : stats.total)}
                </p>
              </div>
            </div>

            {cardTransaction?.rolloverNote && (
              <p className="inline-flex items-center gap-1.5 rounded-lg bg-blue-500/20 px-2.5 py-1 text-xs text-blue-100">
                {cardTransaction.rolloverNote}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenImportPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-500 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-blue-400"
            >
              <FileUp className="h-3.5 w-3.5" />
              Importar fatura (PDF)
            </button>

            <button
              type="button"
              onClick={onToggleAddForm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20"
            >
              <Plus className="h-3.5 w-3.5" />
              Lançar manual
            </button>

            {(items.length > 0 || Boolean(cardTransaction) || Boolean(cardSummary)) && (
              <button
                type="button"
                onClick={onClearMonthCardItems}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/15 px-3 py-2.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/30"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Limpar fatura
              </button>
            )}

            {hasDifference && cardTransaction?.status !== 'paid' && (
              <button
                type="button"
                onClick={() => onSyncTotalToMonthly(stats.total)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-amber-300"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Atualizar fatura no Painel ({formatCurrency(stats.total)})
              </button>
            )}

            {cardTransaction && cardTransaction.status !== 'paid' && (
              <button
                type="button"
                onClick={() => onPayCard(cardTransaction)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-400 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-teal-300"
              >
                <CheckCircle2 className="h-4 w-4" />
                Pagar fatura
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Resumo oficial da Fatura Aberta (prévia importada do app do banco) */}
      {cardSummary && (
        <section className="rounded-2xl border border-sky-200/80 bg-white p-5 shadow-xs dark:border-sky-500/25 dark:bg-[#0d1424]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  <Receipt className="h-4 w-4 text-sky-500" />
                  {cardSummary.isOpenInvoice
                    ? 'Resumo da Fatura Aberta (prévia)'
                    : 'Resumo oficial da fatura'}
                </h3>
                {cardSummary.isOpenInvoice && (
                  <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-600 dark:text-sky-300">
                    Aguardando fechamento
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {cardSummary.isOpenInvoice
                  ? 'Valores extraídos do cabeçalho do banco. Envie um novo print para atualizar ou o PDF fechado quando fechar.'
                  : 'Totais oficiais extraídos do documento da fatura.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {cardSummary.dueDate && (
                <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700 dark:border-slate-700 dark:bg-[#090f1d] dark:text-slate-200">
                  Vencimento: {cardSummary.dueDate.split('-').reverse().join('/')}
                </span>
              )}
              {cardSummary.bestPurchaseDay && (
                <span className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 font-semibold text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300">
                  Melhor dia de compra: {cardSummary.bestPurchaseDay.split('-').reverse().join('/')}
                </span>
              )}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {cardSummary.overdueAmount != null && cardSummary.overdueAmount > 0 && (
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 dark:border-amber-500/25 dark:bg-amber-500/10">
                <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                  Fatura atrasada
                </p>
                <p className="mt-1 text-base font-bold tabular-nums text-amber-900 dark:text-amber-200">
                  {formatCurrency(cardSummary.overdueAmount)}
                </p>
              </div>
            )}

            {cardSummary.singlePurchasesTotal != null && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-[#090f1d]">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Compras à vista
                </p>
                <p className="mt-1 text-base font-bold tabular-nums text-slate-900 dark:text-white">
                  {formatCurrency(cardSummary.singlePurchasesTotal)}
                </p>
              </div>
            )}

            {cardSummary.installmentPurchasesTotal != null && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-[#090f1d]">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Compras parceladas
                </p>
                <p className="mt-1 text-base font-bold tabular-nums text-violet-600 dark:text-violet-300">
                  {formatCurrency(cardSummary.installmentPurchasesTotal)}
                </p>
              </div>
            )}

            {cardSummary.installmentInvoicesTotal != null && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-[#090f1d]">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Faturas parceladas
                </p>
                <p className="mt-1 text-base font-bold tabular-nums text-rose-600 dark:text-rose-300">
                  {formatCurrency(cardSummary.installmentInvoicesTotal)}
                </p>
              </div>
            )}

            {cardSummary.creditsAndPayments != null && (
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3 dark:border-emerald-500/25 dark:bg-emerald-500/10">
                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  Créditos e pagamentos
                </p>
                <p className="mt-1 text-base font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {formatCurrency(cardSummary.creditsAndPayments)}
                </p>
              </div>
            )}

            {cardSummary.nextInvoicesTotal != null && (
              <div className="rounded-xl border border-sky-200/80 bg-sky-50/70 p-3 dark:border-sky-500/25 dark:bg-sky-500/10">
                <p className="text-[11px] font-medium text-sky-700 dark:text-sky-300">
                  Próximas faturas
                </p>
                <p className="mt-1 text-base font-bold tabular-nums text-sky-900 dark:text-sky-200">
                  {formatCurrency(cardSummary.nextInvoicesTotal)}
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 4 Mini KPIs da Fatura */}
      {items.length > 0 && (
        <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800/80 dark:bg-[#0d1424]">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Total detalhado</span>
              <Receipt className="h-4 w-4 text-blue-500" />
            </div>
            <p className="mt-2 text-xl font-bold text-slate-900 dark:text-white">
              {formatCurrency(stats.total)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {items.length} {items.length === 1 ? 'compra lançada' : 'compras lançadas'}
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              setPurchaseFilter((f) => (f === 'installments' ? 'all' : 'installments'))
            }
            className={`rounded-2xl border p-4 text-left transition ${
              purchaseFilter === 'installments'
                ? 'border-violet-500 bg-violet-500/10 ring-1 ring-violet-500/30'
                : 'border-slate-200 bg-white hover:border-violet-400/50 dark:border-slate-800/80 dark:bg-[#0d1424]'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Parceladas</span>
              <Layers className="h-4 w-4 text-violet-500" />
            </div>
            <p className="mt-2 text-xl font-bold text-slate-900 dark:text-white">
              {formatCurrency(stats.installmentTotal)}
            </p>
            <p className="mt-1 text-[11px] font-medium text-violet-500">
              {stats.installmentCount}{' '}
              {stats.installmentCount === 1 ? 'parcela' : 'parcelas'} ({stats.installmentPct}% da
              fatura)
            </p>
          </button>

          <button
            type="button"
            onClick={() => setPurchaseFilter((f) => (f === 'single' ? 'all' : 'single'))}
            className={`rounded-2xl border p-4 text-left transition ${
              purchaseFilter === 'single'
                ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/30'
                : 'border-slate-200 bg-white hover:border-emerald-400/50 dark:border-slate-800/80 dark:bg-[#0d1424]'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>À vista</span>
              <CreditCard className="h-4 w-4 text-emerald-500" />
            </div>
            <p className="mt-2 text-xl font-bold text-slate-900 dark:text-white">
              {formatCurrency(stats.singleTotal)}
            </p>
            <p className="mt-1 text-[11px] font-medium text-emerald-500">
              {stats.singleCount} {stats.singleCount === 1 ? 'compra' : 'compras'} (
              {100 - stats.installmentPct}% da fatura)
            </p>
          </button>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800/80 dark:bg-[#0d1424]">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Maior compra</span>
              <TrendingUp className="h-4 w-4 text-amber-500" />
            </div>
            <p className="mt-2 text-xl font-bold text-slate-900 dark:text-white">
              {stats.biggest ? formatCurrency(stats.biggest.amount) : '—'}
            </p>
            <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
              {stats.biggest
                ? `${stats.biggest.description} · Média ${formatCurrency(stats.avgTicket)}`
                : 'Sem compras'}
            </p>
          </div>
        </section>
      )}

      {/* Resumo de parcelas futuras */}
      {(futureInstallments.months.length > 0 ||
        futureInstallments.finishingThisMonthCount > 0) && (
        <section className="rounded-2xl border border-violet-200/80 bg-white p-5 shadow-xs dark:border-violet-500/25 dark:bg-[#0d1424]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <CalendarClock className="h-4 w-4 text-violet-500" />
                Resumo de parcelas futuras
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Quanto das suas próximas faturas já está comprometido pelas compras parceladas de{' '}
                {formatMonthLabel(monthKey)}.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {futureInstallments.nextMonthTotal > 0 && (
                <div className="rounded-xl border border-violet-500/25 bg-violet-500/10 px-3 py-1.5 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">
                    {formatMonthLabel(futureInstallments.nextMonthKey)}:{' '}
                  </span>
                  <strong className="text-violet-700 dark:text-violet-300">
                    {formatCurrency(futureInstallments.nextMonthTotal)}
                  </strong>
                  <span className="ml-1 text-[11px] text-slate-500 dark:text-slate-400">
                    ({futureInstallments.nextMonthCount} parc.)
                  </span>
                </div>
              )}
              {futureInstallments.totalFutureCommitted > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-[#090f1d]">
                  <span className="text-slate-500 dark:text-slate-400">Total futuro: </span>
                  <strong className="text-slate-900 dark:text-white">
                    {formatCurrency(futureInstallments.totalFutureCommitted)}
                  </strong>
                </div>
              )}
              {futureInstallments.finishingThisMonthCount > 0 && (
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs">
                  <span className="text-emerald-700 dark:text-emerald-300">
                    Encerram agora:{' '}
                    <strong>{formatCurrency(futureInstallments.finishingThisMonthTotal)}</strong> (
                    {futureInstallments.finishingThisMonthCount}{' '}
                    {futureInstallments.finishingThisMonthCount === 1 ? 'parcela' : 'parcelas'})
                  </span>
                </div>
              )}
            </div>
          </div>

          {futureInstallments.months.length > 0 && (
            <div className="mt-4 space-y-2.5">
              {futureInstallments.months.map((m) => {
                const pct =
                  futureInstallments.maxMonthTotal > 0
                    ? Math.max(6, Math.round((m.total / futureInstallments.maxMonthTotal) * 100))
                    : 0
                return (
                  <div key={m.monthKey} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {formatMonthLabel(m.monthKey)}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {m.count} {m.count === 1 ? 'parcela' : 'parcelas'}
                        </span>
                        {m.finishingCount > 0 && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                            {m.finishingCount}{' '}
                            {m.finishingCount === 1 ? 'encerra aqui' : 'encerram aqui'}
                          </span>
                        )}
                      </div>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {formatCurrency(m.total)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800/80">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-violet-500 to-blue-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      )}

      {/* Formulário rápido para adicionar compra no cartão */}
      {showAddForm && (
        <form
          onSubmit={handleQuickAdd}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0d1424] md:grid-cols-12"
        >
          <input
            type="text"
            placeholder="Descrição (ex: Supermercado, Posto, Amazon)"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            required
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white md:col-span-3"
          />
          <input
            type="text"
            inputMode="decimal"
            placeholder="Valor (R$)"
            value={newAmount}
            onChange={(e) => setNewAmount(e.target.value)}
            required
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white md:col-span-2"
          />
          <input
            type="text"
            placeholder="Parcela (ex: 2/6)"
            value={newInstallment}
            onChange={(e) => setNewInstallment(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white md:col-span-2"
          />
          <input
            type="date"
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white md:col-span-2"
          />
          <select
            value={newCategoryId}
            onChange={(e) => setNewCategoryId(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white md:col-span-2"
          >
            {expenseCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 md:col-span-1"
          >
            Salvar
          </button>
        </form>
      )}

      {/* Grade principal: Compras detalhadas + Gráfico Donut da Fatura */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800/80 dark:bg-[#0d1424] lg:col-span-7 xl:col-span-8">
          {/* Cabeçalho e barra de filtros da lista */}
          <div className="mb-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Compras da fatura ({filteredItems.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {filteredItems.length !== items.length
                    ? `Subtotal filtrado: ${formatCurrency(filteredSubtotal)}`
                    : 'Detalhamento completo da fatura sem duplicar no Painel'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {filteredItems.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#070c18] dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    CSV
                  </button>
                )}

                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearMonthCardItems}
                    className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-500 hover:bg-rose-500/20"
                  >
                    Limpar fatura
                  </button>
                )}
              </div>
            </div>

            {/* Filtros: Tipo (Todas / Parceladas / À vista), Categoria, Ordenação e Busca */}
            {items.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-[#070c18]">
                {/* Abas de tipo */}
                <div className="flex rounded-lg bg-slate-200/70 p-0.5 dark:bg-slate-800">
                  {[
                    { id: 'all' as const, label: `Todas (${items.length})` },
                    { id: 'installments' as const, label: `Parceladas (${stats.installmentCount})` },
                    { id: 'single' as const, label: `À vista (${stats.singleCount})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPurchaseFilter(tab.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                        purchaseFilter === tab.id
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Categoria */}
                <select
                  value={selectedCategoryId ?? ''}
                  onChange={(e) => setSelectedCategoryId(e.target.value || null)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#0d1424] dark:text-slate-200"
                >
                  <option value="">Todas as categorias</option>
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                {/* Ordenação */}
                <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 dark:border-slate-700 dark:bg-[#0d1424]">
                  <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
                  <select
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    className="bg-transparent text-xs font-medium text-slate-700 outline-none dark:text-slate-200"
                  >
                    <option value="amount_desc">Maior valor</option>
                    <option value="date_desc">Mais recentes</option>
                    <option value="amount_asc">Menor valor</option>
                    <option value="name_asc">Nome (A–Z)</option>
                  </select>
                </div>

                {/* Busca */}
                <div className="relative min-w-[160px] flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Buscar estabelecimento..."
                    className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#0d1424] dark:text-white"
                  />
                </div>
              </div>
            )}
          </div>

          {filteredItems.length === 0 ? (
            <div className="space-y-4 rounded-xl border border-dashed border-slate-200 px-4 py-12 text-center dark:border-slate-800">
              <div>
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                  {items.length > 0
                    ? 'Nenhuma compra corresponde aos filtros selecionados'
                    : `Nenhum gasto detalhado importado para ${formatMonthLabel(monthKey)}`}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {items.length > 0
                    ? 'Tente limpar a busca ou trocar o filtro de categoria/parceladas.'
                    : 'Use "Importar Extrato / PDF" na barra lateral para importar sua fatura ou clique em "Adicionar compra" no topo.'}
                </p>
              </div>

              {items.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategoryId(null)
                    setPurchaseFilter('all')
                    setSearchTerm('')
                  }}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  Limpar filtros
                </button>
              )}

              {items.length === 0 && otherMonthsWithCardItems.length > 0 && (
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  {otherMonthsWithCardItems.map((m) => (
                    <button
                      key={m.monthKey}
                      type="button"
                      onClick={() => onSelectMonth(m.monthKey)}
                      className="rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-500"
                    >
                      Abrir fatura de {formatMonthLabel(m.monthKey)} ({m.count} itens)
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredItems.map(({ item, installmentInfo }) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {item.description}
                      </p>
                      {installmentInfo && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-bold text-violet-600 dark:text-violet-300">
                          <Layers className="h-2.5 w-2.5" />
                          Parcela {installmentInfo.label}
                          {installmentInfo.remaining > 0
                            ? ` · faltam ${installmentInfo.remaining}`
                            : ' · última'}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Compra em {formatShortDate(item.date)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2.5 sm:justify-end">
                    <select
                      value={item.categoryId}
                      onChange={(e) => onUpdateCardItemCategory(item.id, e.target.value)}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-slate-200"
                    >
                      {expenseCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>

                    <span className="min-w-[92px] text-right text-sm font-bold text-slate-900 dark:text-white">
                      {formatCurrency(item.amount)}
                    </span>

                    <button
                      type="button"
                      onClick={() => onDeleteCardItem(item.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-500"
                      title="Remover item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lg:sticky lg:top-6 lg:col-span-5 xl:col-span-4">
          <CategoryBreakdown
            transactions={itemsAsTransactions}
            categories={categories}
            selectedCategoryId={selectedCategoryId}
            onSelectCategory={setSelectedCategoryId}
          />
        </div>
      </div>
    </div>
  )
}
