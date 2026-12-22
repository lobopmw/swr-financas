import { AlertTriangle, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type {
  Category,
  CreditCardItem,
  Goal,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../types/finance'
import {
  installmentConversionBlock,
  MAX_PURCHASE_INSTALLMENTS,
  splitInstallments,
  type InstallmentPurchase,
} from '../logic/cardPurchase'
import { findFutureSeriesIds, fixedSeriesChanged } from '../logic/fixedSeries'
import { defaultDateForMonth, formatCurrency, formatMonthLabel, shiftMonthKey } from '../utils/format'

interface TransactionModalProps {
  isOpen: boolean
  monthKey: string
  categories: Category[]
  goals?: Goal[]
  editingTransaction: Transaction | null
  /** O lançamento em edição está fora dos totais hoje (marcado ou reconhecido como transferência). */
  editingIsTransfer?: boolean
  onClose: () => void
  /**
   * `applyToFuture`: só vem na edição de um fixo que mudou valor, descrição ou categoria.
   * true = leva a mudança para as próximas ocorrências pendentes; false = só este mês.
   */
  onSave: (
    data: Omit<Transaction, 'id' | 'createdAt'>,
    editingId?: string,
    applyToFuture?: boolean,
  ) => void
  transactions: Transaction[]
  cardItems: CreditCardItem[]
  /**
   * Compra parcelada no cartão: vai para as faturas, no lugar dos lançamentos `replacedIds`.
   * Devolve a mensagem de erro ou null quando lançou.
   */
  onSaveInstallments: (purchase: InstallmentPurchase, replacedIds: string[]) => string | null
}

function parseAmount(text: string): number {
  return Number(text.replace(/\./g, '').replace(',', '.').trim())
}

export function TransactionModal({
  isOpen,
  monthKey,
  categories,
  goals = [],
  editingTransaction,
  editingIsTransfer = false,
  onClose,
  onSave,
  transactions,
  cardItems,
  onSaveInstallments,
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
  const [installments, setInstallments] = useState(1)
  const [removeCopies, setRemoveCopies] = useState(true)
  const [goalId, setGoalId] = useState('')
  const [isTransfer, setIsTransfer] = useState(false)
  const [confirmGoalWithdrawal, setConfirmGoalWithdrawal] = useState(false)
  const [error, setError] = useState('')
  const [pendingSeries, setPendingSeries] = useState<Omit<Transaction, 'id' | 'createdAt'> | null>(null)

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
      setGoalId(editingTransaction.goalId ?? '')
      setConfirmGoalWithdrawal(Boolean(editingTransaction.goalId))
      setIsTransfer(editingIsTransfer)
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
      setGoalId('')
      setConfirmGoalWithdrawal(false)
      setIsTransfer(false)
    }
    setInstallments(1)
    setRemoveCopies(true)
    setError('')
    setPendingSeries(null)
  }, [isOpen, editingTransaction, editingIsTransfer, monthKey, categories])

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

  const isInstallmentPurchase = type === 'expense' && isCreditCard && installments > 1
  const conversionBlock = editingTransaction
    ? installmentConversionBlock(editingTransaction, cardItems)
    : null
  // Cópias do fixo nos próximos meses: parcelar sem tirá-las contaria a compra de novo todo mês.
  const futureCopies =
    isInstallmentPurchase && editingTransaction
      ? findFutureSeriesIds(editingTransaction, transactions)
      : []
  const firstInvoiceMonth = budgetMonth || date.slice(0, 7)

  function installmentsPreview(): string | null {
    const amount = parseAmount(amountInput)
    if (!Number.isFinite(amount) || amount <= 0 || !firstInvoiceMonth) return null
    const parts = splitInstallments(amount, installments)
    const values =
      parts[0] === parts[1]
        ? `${installments}x de ${formatCurrency(parts[0])}`
        : `1ª de ${formatCurrency(parts[0])} e mais ${installments - 1}x de ${formatCurrency(parts[1])}`
    return `${values}, de ${formatMonthLabel(firstInvoiceMonth)} a ${formatMonthLabel(shiftMonthKey(firstInvoiceMonth, installments - 1))}.`
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const parsedAmount = parseAmount(amountInput)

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
    if (isInstallmentPurchase) {
      const replacedIds = editingTransaction
        ? [editingTransaction.id, ...(removeCopies ? futureCopies : [])]
        : []
      const problem =
        conversionBlock ??
        (date
          ? onSaveInstallments(
              {
                description: description.trim(),
                amount: Math.round(parsedAmount * 100) / 100,
                count: installments,
                categoryId,
                date,
                firstMonth: firstInvoiceMonth,
                cardBrand: cardBrand.trim() || 'VISA',
              },
              replacedIds,
            )
          : 'Informe a data de vencimento.')
      if (problem) {
        setError(problem)
        return
      }
      onClose()
      return
    }
    const linkedGoal = type === 'expense' && goalId ? goals.find((g) => g.id === goalId) : undefined
    if (linkedGoal?.protected && !confirmGoalWithdrawal) {
      setError(`Confirme o aviso de proteção para retirar da meta "${linkedGoal.name}".`)
      return
    }

    const data: Omit<Transaction, 'id' | 'createdAt'> = {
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
      goalId: type === 'expense' && goalId ? goalId : undefined,
      // Só grava quando difere do "não marcado" padrão, para a regra automática continuar valendo.
      isTransfer: isTransfer
        ? true
        : editingTransaction && (editingTransaction.isTransfer !== undefined || editingIsTransfer)
          ? false
          : undefined,
    }

    if (editingTransaction && fixedSeriesChanged(editingTransaction, data)) {
      setPendingSeries(data)
      return
    }
    onSave(data, editingTransaction?.id)
    onClose()
  }

  function confirmSeries(applyToFuture: boolean) {
    if (!pendingSeries || !editingTransaction) return
    onSave(pendingSeries, editingTransaction.id, applyToFuture)
    setPendingSeries(null)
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
                  ? 'Ex: Salário, Aluguel, Freelance'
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
              {isCreditCard && (
                <div className="w-full space-y-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                  <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                    Parcelar esta compra
                    <select
                      value={installments}
                      disabled={conversionBlock !== null}
                      onChange={(e) => {
                        setInstallments(Number(e.target.value))
                        setPendingSeries(null)
                        setError('')
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800 outline-none focus:border-teal-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <option value={1}>Não parcelar</option>
                      {Array.from({ length: MAX_PURCHASE_INSTALLMENTS - 1 }, (_, i) => i + 2).map((n) => (
                        <option key={n} value={n}>
                          {n}x
                        </option>
                      ))}
                    </select>
                  </label>
                  {conversionBlock && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{conversionBlock}</p>
                  )}
                  {isInstallmentPurchase && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {installmentsPreview() && (
                        <strong className="block text-slate-700 dark:text-slate-200">
                          {installmentsPreview()}
                        </strong>
                      )}
                      O valor acima é o total da compra. Cada parcela entra na fatura do cartão do mês
                      e soma no total dela.
                    </p>
                  )}
                  {futureCopies.length > 0 && (
                    <label className="flex cursor-pointer items-start gap-2 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      <input
                        type="checkbox"
                        checked={removeCopies}
                        onChange={(e) => setRemoveCopies(e.target.checked)}
                        className="mt-0.5 rounded"
                      />
                      Remover também {futureCopies.length}{' '}
                      {futureCopies.length === 1 ? 'cópia pendente' : 'cópias pendentes'} deste fixo nos
                      próximos meses
                    </label>
                  )}
                </div>
              )}
            </div>
          )}

          {type === 'expense' && !isInstallmentPurchase && goals.length > 0 && (
            <div className="space-y-2 rounded-xl border border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Vincular retirada a uma meta (opcional)
              </label>
              <select
                value={goalId}
                onChange={(e) => {
                  setGoalId(e.target.value)
                  setConfirmGoalWithdrawal(false)
                  setError('')
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="">Nenhuma meta</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} {g.protected ? '(Protegida)' : ''}
                  </option>
                ))}
              </select>

              {(() => {
                const sel = goals.find((g) => g.id === goalId)
                if (!sel?.protected) return null
                return (
                  <div className="rounded-lg border border-amber-400/50 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200">
                    <p className="flex items-center gap-1.5 font-bold">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                      Alerta de proteção: "{sel.name}"
                    </p>
                    <p className="mt-0.5 text-[11px] opacity-90">
                      Esta saída usará dinheiro guardado nesta meta protegida.
                    </p>
                    <label className="mt-2 flex cursor-pointer items-center gap-2 text-[11px] font-semibold">
                      <input
                        type="checkbox"
                        checked={confirmGoalWithdrawal}
                        onChange={(e) => {
                          setConfirmGoalWithdrawal(e.target.checked)
                          setError('')
                        }}
                        className="rounded text-amber-600 focus:ring-amber-500"
                      />
                      Confirmo que esta retirada é realmente necessária
                    </label>
                  </div>
                )
              })()}
            </div>
          )}

          {!isInstallmentPurchase && (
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

              <label
                title="Aplicação/resgate, pagamento da fatura, crédito do 13º ou Pix entre suas contas: aparece na lista, mas não soma em ganhos e gastos."
                className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                <input
                  type="checkbox"
                  checked={isTransfer}
                  onChange={(e) => setIsTransfer(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                />
                Transferência (não soma nos totais)
              </label>
            </div>
          )}

          {error && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}

          {pendingSeries ? (
            <div className="space-y-3 rounded-xl border border-teal-200 bg-teal-50 p-3 dark:border-teal-900 dark:bg-teal-950/40">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Aplicar também aos próximos meses?
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Muda valor, descrição e categoria dos próximos meses deste fixo que ainda estão
                pendentes. Os já pagos/recebidos e os que vieram do banco ficam como estão.
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingSeries(null)}
                  className="rounded-xl px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={() => confirmSeries(false)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-white dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Só este mês
                </button>
                <button
                  type="button"
                  onClick={() => confirmSeries(true)}
                  className="rounded-xl bg-teal-600 px-3 py-2 text-sm font-semibold text-white shadow-xs hover:bg-teal-700"
                >
                  Este e os próximos
                </button>
              </div>
            </div>
          ) : (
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
                {isInstallmentPurchase
                  ? `Parcelar em ${installments}x`
                  : editingTransaction
                    ? 'Salvar alterações'
                    : 'Adicionar'}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  )
}
