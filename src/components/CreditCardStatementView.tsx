import {
  ArrowUpDown,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Download,
  FileUp,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { detectInstallment, projectFutureInstallments } from '../logic/installments'
import type { CardLimitsSnapshot } from '../logic/cardLimits'
import type { CardStatementSummary, Category, CreditCardItem, Transaction } from '../types/finance'
import {
  defaultDateForMonth,
  formatCurrency,
  formatMonthLabel,
  formatShortDate,
} from '../utils/format'
import { CardLimitsPanel } from './CardLimitsPanel'
import { CategoryBreakdown } from './CategoryBreakdown'

type PurchaseFilter = 'all' | 'installments' | 'single'
type StatementTab = 'items' | 'future' | 'categories'
type SortMode = 'date_desc' | 'amount_desc' | 'amount_asc' | 'name_asc'

/** Compras mostradas de cada vez; busca, filtros, totais e CSV usam sempre todas. */
const PAGE_SIZE = 15

const tileValueClass =
  'text-lg font-extrabold tracking-tight tabular-nums text-slate-900 dark:text-white sm:text-xl'
const tileNoteClass = 'text-xs text-slate-500 dark:text-slate-400'

interface CreditCardStatementViewProps {
  monthKey: string
  categories: Category[]
  cardTransaction: Transaction | null
  cardSummary?: CardStatementSummary | null
  /** Limites vindos do banco (null: não mostra o bloco). */
  cardLimits: CardLimitsSnapshot | null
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
  cardLimits,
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
  const [tab, setTab] = useState<StatementTab>('items')
  const [shown, setShown] = useState({ list: '', count: PAGE_SIZE })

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
  const [newCategoryId, setNewCategoryId] = useState(() => expenseCategories[0]?.id ?? 'exp-outros')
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
  const heroTotal = panelTotal > 0 ? panelTotal : stats.total
  const dueDateDisplay = (cardTransaction?.date || cardSummary?.dueDate || '')
    .split('-')
    .reverse()
    .join('/')
  const bestDayDisplay = cardSummary?.bestPurchaseDay
    ? cardSummary.bestPurchaseDay.split('-').reverse().slice(0, 2).join('/')
    : null

  const useSummaryBreakdown = Boolean(
    cardSummary &&
    (cardSummary.singlePurchasesTotal != null ||
      cardSummary.installmentPurchasesTotal != null ||
      cardSummary.installmentInvoicesTotal != null),
  )
  const singleDisplay = useSummaryBreakdown
    ? (cardSummary?.singlePurchasesTotal ?? 0)
    : stats.singleTotal
  const singlePctDisplay =
    heroTotal > 0 ? Math.min(100, Math.round((singleDisplay / heroTotal) * 100)) : 0

  const parcPurchasesDisplay = cardSummary?.installmentPurchasesTotal ?? 0
  const parcInvoicesDisplay = cardSummary?.installmentInvoicesTotal ?? 0
  const parcTotalDisplay = useSummaryBreakdown
    ? Math.round((parcPurchasesDisplay + parcInvoicesDisplay) * 100) / 100
    : stats.installmentTotal
  const parcPctDisplay =
    heroTotal > 0 ? Math.min(100, Math.round((parcTotalDisplay / heroTotal) * 100)) : 0

  const futureTotalDisplay =
    cardSummary?.nextInvoicesTotal != null
      ? cardSummary.nextInvoicesTotal
      : futureInstallments.totalFutureCommitted > 0
        ? futureInstallments.totalFutureCommitted
        : null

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
      return (
        b.item.date.localeCompare(a.item.date) || b.item.createdAt.localeCompare(a.item.createdAt)
      )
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

  const hasFuture =
    futureInstallments.months.length > 0 || futureInstallments.finishingThisMonthCount > 0
  const tabs: { id: StatementTab; label: string }[] = [
    { id: 'items', label: `Compras (${items.length})` },
    ...(hasFuture ? [{ id: 'future' as const, label: 'Parcelas futuras' }] : []),
    { id: 'categories', label: 'Categorias' },
  ]
  // Mês sem parcelas futuras não tem essa aba: volta para Compras.
  const activeTab: StatementTab = tab === 'future' && !hasFuture ? 'items' : tab

  // Trocar de mês ou de filtro volta ao primeiro lote.
  const listKey = [monthKey, selectedCategoryId, purchaseFilter, sortMode, searchTerm].join('|')
  const shownCount = shown.list === listKey ? shown.count : PAGE_SIZE
  const visibleItems = filteredItems.slice(0, shownCount)
  const hiddenCount = filteredItems.length - visibleItems.length

  function togglePurchaseFilter(kind: 'single' | 'installments') {
    if (items.length === 0) return
    setPurchaseFilter((f) => (f === kind ? 'all' : kind))
    setTab('items')
  }

  function handleTabKeyDown(e: React.KeyboardEvent) {
    const last = tabs.length - 1
    const at = tabs.findIndex((t) => t.id === activeTab)
    const next =
      e.key === 'ArrowRight'
        ? at === last
          ? 0
          : at + 1
        : e.key === 'ArrowLeft'
          ? at === 0
            ? last
            : at - 1
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? last
              : -1
    if (next < 0) return
    e.preventDefault()
    setTab(tabs[next].id)
    document.getElementById(`fatura-tab-${tabs[next].id}`)?.focus()
  }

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
    <div className="fatura-escala space-y-3">
      <CardLimitsPanel snapshot={cardLimits} monthKey={monthKey} />

      {/* Resumo da fatura: situação, ações e os quatro números num bloco só */}
      <section className="rounded-2xl border border-sky-200/80 bg-white p-3 shadow-xs dark:border-sky-500/25 dark:bg-[#0d1424] sm:px-4">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
                <CreditCard className="h-4 w-4 text-sky-500" />
                {cardName}
              </span>
              <span className="inline-flex flex-col items-center rounded-md bg-white px-2 py-0.5 shadow-xs ring-1 ring-blue-950/15">
                <span className="text-xs font-black italic leading-none tracking-wider text-[#1A1F71]">
                  {(cardTransaction?.cardBrand ?? cardSummary?.cardBrand ?? 'VISA').toUpperCase()}
                </span>
                <span className="mt-0.5 h-[2px] w-full rounded-full bg-[#F7B600]" />
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  cardTransaction?.status === 'paid'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : isOpenPreview
                      ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                }`}
              >
                {cardTransaction?.status === 'paid'
                  ? 'Fatura paga'
                  : isOpenPreview
                    ? 'Fatura aberta (prévia)'
                    : 'Fatura fechada'}
              </span>
              {items.length > 0 && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  · {items.length} {items.length === 1 ? 'item detalhado' : 'itens detalhados'} (
                  <strong className="tabular-nums text-slate-700 dark:text-slate-200">
                    {formatCurrency(stats.total)}
                  </strong>
                  )
                </span>
              )}
            </div>

            {cardTransaction?.rolloverNote && (
              <p className="inline-flex items-center gap-1.5 rounded-lg bg-blue-500/12 px-2.5 py-1 text-xs font-medium text-blue-700 dark:text-blue-200">
                {cardTransaction.rolloverNote}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">
            <button
              type="button"
              onClick={onOpenImportPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-sky-500 md:hidden"
            >
              <FileUp className="h-3.5 w-3.5" />
              Importar fatura
            </button>

            <button
              type="button"
              onClick={onToggleAddForm}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
            >
              <Plus className="h-3.5 w-3.5" />
              Lançar manual
            </button>

            {(items.length > 0 || Boolean(cardTransaction) || Boolean(cardSummary)) && (
              <button
                type="button"
                onClick={onClearMonthCardItems}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Limpar fatura
              </button>
            )}

            {hasDifference && cardTransaction?.status !== 'paid' && (
              <button
                type="button"
                onClick={() => onSyncTotalToMonthly(stats.total)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-300"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Atualizar Painel ({formatCurrency(stats.total)})
              </button>
            )}

            {cardTransaction && cardTransaction.status !== 'paid' && (
              <button
                type="button"
                onClick={() => onPayCard(cardTransaction)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-sm shadow-teal-500/25 transition hover:from-emerald-400 hover:to-teal-400"
              >
                <CheckCircle2 className="h-4 w-4" />
                Pagar fatura
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 xl:grid-cols-4">
          <div className="rounded-xl border border-sky-400/45 bg-sky-500/10 px-3 py-2">
            <p className="text-xs font-semibold text-sky-700 dark:text-sky-300">
              {cardTransaction?.status === 'paid'
                ? 'Total pago da fatura'
                : isOpenPreview
                  ? 'Total da fatura (prévia)'
                  : 'Total da fatura'}
            </p>
            <p className={tileValueClass}>{formatCurrency(heroTotal)}</p>
            <p className={tileNoteClass}>
              {dueDateDisplay && `Vencimento: ${dueDateDisplay}`}
              {dueDateDisplay && bestDayDisplay && ' · '}
              {bestDayDisplay && `Melhor dia: ${bestDayDisplay}`}
              {!dueDateDisplay && !bestDayDisplay && formatMonthLabel(monthKey)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => togglePurchaseFilter('single')}
            aria-pressed={purchaseFilter === 'single'}
            className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition ${
              purchaseFilter === 'single'
                ? 'border-emerald-400 bg-emerald-500/15 ring-1 ring-emerald-400/40'
                : 'border-slate-200 hover:border-emerald-400/60 dark:border-emerald-500/25'
            }`}
          >
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              Compras à vista
            </p>
            <p className={tileValueClass}>{formatCurrency(singleDisplay)}</p>
            <p className={tileNoteClass}>
              {singlePctDisplay}% da fatura
              {!useSummaryBreakdown && items.length > 0
                ? ` · ${stats.singleCount} ${stats.singleCount === 1 ? 'compra' : 'compras'}`
                : ''}
            </p>
          </button>

          <button
            type="button"
            onClick={() => togglePurchaseFilter('installments')}
            aria-pressed={purchaseFilter === 'installments'}
            className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition ${
              purchaseFilter === 'installments'
                ? 'border-violet-400 bg-violet-500/15 ring-1 ring-violet-400/40'
                : 'border-slate-200 hover:border-violet-400/60 dark:border-violet-500/25'
            }`}
          >
            <p className="text-xs font-semibold text-violet-700 dark:text-violet-300">
              Total parcelado no mês
            </p>
            <p className={tileValueClass}>{formatCurrency(parcTotalDisplay)}</p>
            <p className={tileNoteClass}>
              {useSummaryBreakdown
                ? `Compras: ${formatCurrency(parcPurchasesDisplay)} · Faturas: ${formatCurrency(parcInvoicesDisplay)}`
                : `${stats.installmentCount} ${stats.installmentCount === 1 ? 'parcela' : 'parcelas'} (${parcPctDisplay}% da fatura)`}
            </p>
          </button>

          {/* Próximas faturas (ou maior compra, quando não houver comprometimento futuro) */}
          <div className="rounded-xl border border-slate-200 px-3 py-2 dark:border-amber-500/25">
            <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
              {futureTotalDisplay != null ? 'Próximas faturas' : 'Maior compra'}
            </p>
            <p className={tileValueClass}>
              {futureTotalDisplay != null
                ? formatCurrency(futureTotalDisplay)
                : stats.biggest
                  ? formatCurrency(stats.biggest.amount)
                  : '—'}
            </p>
            <p className={tileNoteClass}>
              {cardSummary &&
              (cardSummary.overdueAmount != null || cardSummary.creditsAndPayments != null)
                ? [
                    cardSummary.overdueAmount != null && cardSummary.overdueAmount > 0
                      ? `Atrasada: ${formatCurrency(cardSummary.overdueAmount)}`
                      : '',
                    cardSummary.creditsAndPayments != null
                      ? `Créditos: ${formatCurrency(cardSummary.creditsAndPayments)}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : futureTotalDisplay != null
                  ? 'Comprometido nos meses seguintes'
                  : stats.biggest
                    ? `${stats.biggest.description} · Média ${formatCurrency(stats.avgTicket)}`
                    : 'Sem compras detalhadas'}
            </p>
          </div>
        </div>
      </section>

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

      <div
        role="tablist"
        aria-label="Detalhes da fatura"
        onKeyDown={handleTabKeyDown}
        className="flex gap-1 border-b border-slate-200 dark:border-slate-700"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            id={`fatura-tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={activeTab === t.id}
            aria-controls="fatura-painel"
            tabIndex={activeTab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold transition ${
              activeTab === t.id
                ? 'border-sky-500 text-sky-700 dark:text-sky-300'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div id="fatura-painel" role="tabpanel" aria-labelledby={`fatura-tab-${activeTab}`}>
        {activeTab === 'items' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800/80 dark:bg-[#0d1424] sm:p-4">
            <div className="mb-2 space-y-2">
              {/* Filtros: Tipo (Todas / Parceladas / À vista), Categoria, Ordenação e Busca */}
              {items.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {/* Abas de tipo */}
                  <div className="flex rounded-lg bg-slate-200/70 p-0.5 dark:bg-slate-800">
                    {[
                      { id: 'all' as const, label: `Todas (${items.length})` },
                      {
                        id: 'installments' as const,
                        label: `Parceladas (${stats.installmentCount})`,
                      },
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

                  {filteredItems.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      title="Baixar em CSV todas as compras filtradas"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#070c18] dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      CSV
                    </button>
                  )}
                </div>
              )}
              {filteredItems.length !== items.length && (
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {filteredItems.length} de {items.length} compras · Subtotal filtrado:{' '}
                  <strong className="tabular-nums">{formatCurrency(filteredSubtotal)}</strong>
                </p>
              )}
            </div>

            {filteredItems.length === 0 ? (
              <div className="space-y-4 rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center dark:border-slate-800">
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
              <>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {visibleItems.map(({ item, installmentInfo }) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-1.5 sm:flex-nowrap lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,2fr)_minmax(0,3fr)_minmax(8rem,auto)_auto]"
                    >
                      <div className="flex min-w-0 basis-full items-baseline gap-2 sm:flex-1 sm:basis-auto">
                        <p
                          className="min-w-0 truncate text-sm font-semibold text-slate-900 dark:text-white"
                          title={item.description}
                        >
                          {item.description}
                        </p>
                        <span className="ml-auto shrink-0 text-sm font-bold tabular-nums text-slate-900 dark:text-white sm:hidden">
                          {formatCurrency(item.amount)}
                        </span>
                        {installmentInfo && (
                          <span className="hidden shrink-0 rounded-full bg-violet-500/15 px-2 py-0.5 text-xs font-semibold text-violet-700 dark:text-violet-300 sm:inline">
                            Parcela {installmentInfo.label}
                            {installmentInfo.remaining > 0
                              ? ` · faltam ${installmentInfo.remaining}`
                              : ' · última'}
                          </span>
                        )}
                      </div>
                      <span className="min-w-0 flex-1 truncate text-xs text-slate-500 dark:text-slate-400 sm:flex-none">
                        <span className="max-sm:hidden">Compra em </span>
                        {formatShortDate(item.date)}
                        {installmentInfo && (
                          <span className="font-semibold text-violet-700 dark:text-violet-300 sm:hidden">
                            {' '}
                            · {installmentInfo.label}
                            {installmentInfo.remaining > 0
                              ? `, faltam ${installmentInfo.remaining}`
                              : ', última'}
                          </span>
                        )}
                      </span>
                      <select
                        value={item.categoryId}
                        onChange={(e) => onUpdateCardItemCategory(item.id, e.target.value)}
                        aria-label={`Categoria de ${item.description}`}
                        className="w-32 shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-slate-200 sm:w-44 sm:py-1 lg:w-full lg:max-w-xs"
                      >
                        {expenseCategories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <span className="hidden min-w-28 shrink-0 text-right text-sm font-bold tabular-nums text-slate-900 dark:text-white sm:block">
                        {formatCurrency(item.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteCardItem(item.id)}
                        className="shrink-0 rounded-lg p-2.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-500 sm:p-1.5"
                        title="Remover item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
                {hiddenCount > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800/80">
                    <button
                      type="button"
                      onClick={() => setShown({ list: listKey, count: shownCount + PAGE_SIZE })}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
                    >
                      Mostrar mais {Math.min(PAGE_SIZE, hiddenCount)}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShown({ list: listKey, count: filteredItems.length })}
                      className="rounded-lg px-3 py-2 text-xs font-semibold text-sky-700 hover:underline dark:text-sky-300"
                    >
                      Mostrar todas ({filteredItems.length})
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === 'future' && (
          <section className="rounded-2xl border border-violet-200/80 bg-white p-4 shadow-xs dark:border-violet-500/25 dark:bg-[#0d1424]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <CalendarClock className="h-4 w-4 text-violet-500" />
                  Parcelas futuras
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Projeção a partir das parcelas de {formatMonthLabel(monthKey)}
                </p>
              </div>
              {futureInstallments.totalFutureCommitted > 0 && (
                <span className="rounded-lg bg-violet-500/15 px-2.5 py-1 text-xs font-bold tabular-nums text-violet-700 dark:text-violet-300">
                  {formatCurrency(futureInstallments.totalFutureCommitted)}
                </span>
              )}
            </div>

            {futureInstallments.finishingThisMonthCount > 0 && (
              <div className="mt-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                Encerram agora:{' '}
                <strong className="tabular-nums">
                  {formatCurrency(futureInstallments.finishingThisMonthTotal)}
                </strong>{' '}
                ({futureInstallments.finishingThisMonthCount}{' '}
                {futureInstallments.finishingThisMonthCount === 1 ? 'parcela' : 'parcelas'})
              </div>
            )}

            {futureInstallments.months.length > 0 && (
              <div className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
                {futureInstallments.months.map((m) => {
                  const pct =
                    futureInstallments.maxMonthTotal > 0
                      ? Math.max(8, Math.round((m.total / futureInstallments.maxMonthTotal) * 100))
                      : 0
                  return (
                    <div key={m.monthKey} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {formatMonthLabel(m.monthKey)}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            · {m.count} {m.count === 1 ? 'parc.' : 'parcs.'}
                          </span>
                          {m.finishingCount > 0 && (
                            <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                              -{m.finishingCount}
                            </span>
                          )}
                        </div>
                        <span className="font-bold tabular-nums text-slate-900 dark:text-white">
                          {formatCurrency(m.total)}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800/80">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-violet-500 to-sky-500 transition-all"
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

        {activeTab === 'categories' && (
          <div className="space-y-2">
            {selectedCategoryId && (
              <button
                type="button"
                onClick={() => setTab('items')}
                className="rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-sky-500"
              >
                Ver {filteredItems.length} {filteredItems.length === 1 ? 'compra' : 'compras'} de{' '}
                {categoryNameMap.get(selectedCategoryId) ?? 'Outros'}
              </button>
            )}
            <CategoryBreakdown
              transactions={itemsAsTransactions}
              categories={categories}
              selectedCategoryId={selectedCategoryId}
              onSelectCategory={setSelectedCategoryId}
              sideBySide
            />
          </div>
        )}
      </div>
    </div>
  )
}
