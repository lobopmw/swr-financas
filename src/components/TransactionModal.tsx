import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Category, Transaction, TransactionStatus, TransactionType } from '../types/finance'
import { defaultDateForMonth } from '../utils/format'

interface TransactionModalProps {
  isOpen: boolean
  monthKey: string
  categories: Category[]
  editingTransaction: Transaction | null
  onClose: () => void
  onSave: (data: Omit<Transaction, 'id' | 'createdAt'>, editingId?: string) => void
}

export function TransactionModal({
  isOpen,
  monthKey,
  categories,
  editingTransaction,
  onClose,
  onSave,
}: TransactionModalProps) {
  const [type, setType] = useState<TransactionType>('expense')
  const [amountInput, setAmountInput] = useState('')
  const [description, setDescription] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [date, setDate] = useState(defaultDateForMonth(monthKey))
  const [budgetMonth, setBudgetMonth] = useState(monthKey)
  const [status, setStatus] = useState<TransactionStatus>('pending')
  const [isFixed, setIsFixed] = useState(false)
  const [isCreditCard, setIsCreditCard] = useState(false)
  const [cardBrand, setCardBrand] = useState('VISA')
  const [error, setError] = useState('')

  const availableCategories = categories.filter((c) => c.type === type && c.active)

  useEffect(() => {
    if (!isOpen) return

    if (editingTransaction) {
      setType(editingTransaction.type)
      setAmountInput(editingTransaction.amount.toFixed(2).replace('.', ','))
      setDescription(editingTransaction.description)
      setCategoryId(editingTransaction.categoryId)
      setDate(editingTransaction.date)
      setBudgetMonth(editingTransaction.budgetMonth || editingTransaction.date.slice(0, 7))
      setStatus(editingTransaction.status)
      setIsFixed(editingTransaction.isFixed)
      setIsCreditCard(Boolean(editingTransaction.isCreditCard))
      setCardBrand(editingTransaction.cardBrand ?? 'VISA')
    } else {
      setType('expense')
      setAmountInput('')
      setDescription('')
      const firstExpenseCat = categories.find((c) => c.type === 'expense' && c.active)
      setCategoryId(firstExpenseCat?.id ?? '')
      setDate(defaultDateForMonth(monthKey))
      setBudgetMonth(monthKey)
      setStatus('pending')
      setIsFixed(false)
      setIsCreditCard(false)
      setCardBrand('VISA')
    }
    setError('')
  }, [isOpen, editingTransaction, monthKey, categories])

  function handleTypeChange(nextType: TransactionType) {
    setType(nextType)
    const validForType = categories.some((c) => c.id === categoryId && c.type === nextType)
    if (!validForType) {
      const first = categories.find((c) => c.type === nextType && c.active)
      setCategoryId(first?.id ?? '')
    }
    if (nextType === 'income') {
      setIsCreditCard(false)
    }
  }

  if (!isOpen) return null

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const normalized = amountInput.replace(/\./g, '').replace(',', '.').trim()
    const parsedAmount = Number(normalized)

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Informe um valor maior que zero.')
      return
    }
    if (!description.trim()) {
      setError('Informe uma descrição curta (ex: Energia Elétrica, Salário).')
      return
    }
    if (!categoryId) {
      setError('Selecione uma categoria.')
      return
    }

    onSave(
      {
        type,
        amount: Math.round(parsedAmount * 100) / 100,
        description: description.trim(),
        categoryId,
        date,
        budgetMonth: budgetMonth && budgetMonth !== date.slice(0, 7) ? budgetMonth : undefined,
        status,
        isFixed,
        isCreditCard: type === 'expense' ? isCreditCard : false,
        cardBrand: type === 'expense' && isCreditCard ? cardBrand.trim() || 'VISA' : undefined,
        paidAt: status === 'paid' ? editingTransaction?.paidAt ?? date : undefined,
        paidAmount: status === 'paid' ? undefined : editingTransaction?.paidAmount,
        rolloverNote: editingTransaction?.rolloverNote,
      },
      editingTransaction?.id,
    )
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-2xl bg-white p-6 shadow-2xl dark:border dark:border-slate-800 dark:bg-slate-900 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {editingTransaction ? 'Editar lançamento' : 'Novo lançamento'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => handleTypeChange('expense')}
              className={`rounded-lg py-2 text-sm font-semibold transition ${
                type === 'expense'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Despesa
            </button>
            <button
              type="button"
              onClick={() => handleTypeChange('income')}
              className={`rounded-lg py-2 text-sm font-semibold transition ${
                type === 'income'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Ganho
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Valor (R$)
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                autoFocus
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-semibold text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Data de vencimento real
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => {
                  const nextDate = e.target.value
                  // Se o mês no painel acompanhava o vencimento, acompanha; se era adiado, preserva
                  if (budgetMonth === date.slice(0, 7) && nextDate.length >= 7) {
                    setBudgetMonth(nextDate.slice(0, 7))
                  }
                  setDate(nextDate)
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Mês no Painel (mês em que será paga)
            </label>
            <input
              type="month"
              value={budgetMonth}
              onChange={(e) => setBudgetMonth(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Use um mês diferente do vencimento para contas atrasadas que serão pagas no mês seguinte.
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Descrição
            </label>
            <input
              type="text"
              placeholder={
                type === 'income'
                  ? 'Ex: Salário, Projeto Redenção, Projeto ESMAT'
                  : 'Ex: Energia Elétrica, Escola Mariana, Banco do Brasil'
              }
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Categoria
            </label>
            <select
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value)
                if (e.target.value === 'exp-cartao') {
                  setIsCreditCard(true)
                }
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              {availableCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          {type === 'expense' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={isCreditCard}
                  onChange={(e) => setIsCreditCard(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                />
                É fatura de cartão de crédito
              </label>
              {isCreditCard && (
                <input
                  type="text"
                  value={cardBrand}
                  onChange={(e) => setCardBrand(e.target.value)}
                  placeholder="VISA"
                  className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold uppercase text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-3 dark:bg-slate-800/60">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStatus('pending')}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  status === 'pending'
                    ? 'bg-amber-500 text-white'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
                }`}
              >
                Pendente
              </button>
              <button
                type="button"
                onClick={() => setStatus('paid')}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  status === 'paid'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
                }`}
              >
                {type === 'income' ? 'Recebido' : 'Pago'}
              </button>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={isFixed}
                onChange={(e) => setIsFixed(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
              />
              Fixo mensal (repete 12 meses)
            </label>
          </div>

          {error && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-700"
            >
              {editingTransaction ? 'Salvar alterações' : 'Adicionar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
