import {
  CheckCircle2,
  CreditCard,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Category, CreditCardItem, Transaction } from '../types/finance'
import {
  defaultDateForMonth,
  formatCurrency,
  formatMonthLabel,
  formatShortDate,
} from '../utils/format'
import { CategoryBreakdown } from './CategoryBreakdown'

interface CreditCardStatementViewProps {
  monthKey: string
  categories: Category[]
  cardTransaction: Transaction | null
  items: CreditCardItem[]
  otherMonthsWithCardItems: { monthKey: string; count: number }[]
  misplacedMonthsInPanel: { monthKey: string; count: number }[]
  showAddForm: boolean
  onCloseAddForm: () => void
  onPayCard: (tx: Transaction) => void
  onSelectMonth: (monthKey: string) => void
  onBringPanelMonthToStatement: (sourcePanelMonth: string, targetInvoiceMonth: string) => void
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
  items,
  otherMonthsWithCardItems,
  misplacedMonthsInPanel,
  showAddForm,
  onCloseAddForm,
  onPayCard,
  onSelectMonth,
  onBringPanelMonthToStatement,
  onAddCardItem,
  onUpdateCardItemCategory,
  onDeleteCardItem,
  onClearMonthCardItems,
  onSyncTotalToMonthly,
}: CreditCardStatementViewProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense' && c.active && c.id !== 'exp-cartao'),
    [categories],
  )

  const [newDesc, setNewDesc] = useState('')
  const [newAmount, setNewAmount] = useState('')
  const [newDate, setNewDate] = useState(() => defaultDateForMonth(monthKey))
  const [newCategoryId, setNewCategoryId] = useState(
    () => expenseCategories[0]?.id ?? 'exp-outros',
  )

  const detailedTotal = useMemo(
    () => Math.round(items.reduce((sum, it) => sum + it.amount, 0) * 100) / 100,
    [items],
  )

  const cardName = cardTransaction?.description || 'Banco do Brasil'
  const panelTotal = cardTransaction?.amount ?? 0
  const hasDifference =
    items.length > 0 && Math.abs(detailedTotal - panelTotal) > 0.01

  const filteredItems = useMemo(() => {
    return items
      .filter((it) => {
        if (selectedCategoryId && it.categoryId !== selectedCategoryId) return false
        if (searchTerm.trim()) {
          return it.description.toLowerCase().includes(searchTerm.trim().toLowerCase())
        }
        return true
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  }, [items, selectedCategoryId, searchTerm])

  // Adapta CreditCardItem para o formato aceito pelo CategoryBreakdown (reaproveita o gráfico donut interativo)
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
    })
    setNewDesc('')
    setNewAmount('')
    onCloseAddForm()
  }

  return (
    <div className="space-y-5">
      {/* Cabeçalho / Resumo da Fatura */}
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
            </div>

            <h2 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
              {cardName}
            </h2>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-300">
              <span>
                Fatura no Painel:{' '}
                <strong className="text-white">{formatCurrency(panelTotal)}</strong>
              </span>
              <span>
                Soma dos {items.length} itens detalhados:{' '}
                <strong className="text-teal-300">{formatCurrency(detailedTotal)}</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {hasDifference && (
              <button
                type="button"
                onClick={() => onSyncTotalToMonthly(detailedTotal)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-amber-300"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Atualizar fatura no Painel ({formatCurrency(detailedTotal)})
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

      {/* Formulário rápido para adicionar compra no cartão */}
      {showAddForm && (
        <form
          onSubmit={handleQuickAdd}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0d1424] md:grid-cols-12"
        >
          <input
            type="text"
            placeholder="Descrição (ex: Supermercado, Posto, Amazon 2/6)"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            required
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white md:col-span-4"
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
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 md:col-span-2"
          >
            Salvar item
          </button>
        </form>
      )}

      {/* Grade principal: Compras detalhadas + Gráfico Donut da Fatura */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800/80 dark:bg-[#0d1424] lg:col-span-7 xl:col-span-8">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Compras da fatura ({filteredItems.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Estes itens detalham a fatura sem duplicar os gastos do Painel principal
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar compra..."
                  className="w-48 rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
                />
              </div>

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

          {filteredItems.length === 0 ? (
            <div className="space-y-4 rounded-xl border border-dashed border-slate-200 px-4 py-12 text-center dark:border-slate-800">
              <div>
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                  Nenhum gasto detalhado importado para {formatMonthLabel(monthKey)}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Use &ldquo;Importar Extrato / PDF&rdquo; na barra lateral para importar sua fatura
                  ou clique em &ldquo;Adicionar compra&rdquo; no topo.
                </p>
              </div>

              {otherMonthsWithCardItems.length > 0 && (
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

              {misplacedMonthsInPanel.length > 0 && (
                <div className="mx-auto max-w-lg rounded-xl border border-blue-500/30 bg-blue-500/10 p-3.5 text-center">
                  <p className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                    Encontramos compras importadas no Painel que parecem ser de fatura do cartão:
                  </p>
                  <div className="mt-2.5 flex flex-wrap justify-center gap-2">
                    {misplacedMonthsInPanel.map((m) => (
                      <button
                        key={m.monthKey}
                        type="button"
                        onClick={() => onBringPanelMonthToStatement(m.monthKey, monthKey)}
                        className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-500"
                      >
                        Trazer {m.count} itens de {formatMonthLabel(m.monthKey)} para esta fatura
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredItems.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {item.description}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Compra em {formatShortDate(item.date)}
                      {item.installment ? ` · Parcela ${item.installment}` : ''}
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
