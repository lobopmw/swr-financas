import { ArrowRight, CheckCircle2, CreditCard, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Transaction } from '../types/finance'
import {
  formatCurrency,
  formatMonthLabel,
  getRemainingAmount,
  getTodayDateInput,
  shiftMonthKey,
} from '../utils/format'

export interface PayConfirmPayload {
  transactionId: string
  amountPaidNow: number
  paidAt: string
  rolloverRemainder: boolean
}

interface PayTransactionModalProps {
  transaction: Transaction | null
  onClose: () => void
  onConfirm: (payload: PayConfirmPayload) => void
}

export function PayTransactionModal({
  transaction,
  onClose,
  onConfirm,
}: PayTransactionModalProps) {
  const [amountInput, setAmountInput] = useState('')
  const [paidAt, setPaidAt] = useState(getTodayDateInput())
  const [rolloverRemainder, setRolloverRemainder] = useState(true)
  const [error, setError] = useState('')

  const remaining = transaction ? getRemainingAmount(transaction) : 0

  useEffect(() => {
    if (!transaction) return
    const rem = getRemainingAmount(transaction)
    setAmountInput(rem.toFixed(2).replace('.', ','))
    setPaidAt(getTodayDateInput())
    setRolloverRemainder(true)
    setError('')
  }, [transaction])

  if (!transaction) return null

  const normalized = amountInput.replace(/\./g, '').replace(',', '.').trim()
  const parsedAmount = Number(normalized)
  const isValidAmount = Number.isFinite(parsedAmount) && parsedAmount > 0
  const isPartialCardPayment =
    Boolean(transaction.isCreditCard) && isValidAmount && parsedAmount < remaining - 0.009
  const remainderAfterPayment = isPartialCardPayment
    ? Math.max(Math.round((remaining - parsedAmount) * 100) / 100, 0)
    : 0

  const currentMonthKey = transaction.date.slice(0, 7)
  const nextMonthLabel = formatMonthLabel(shiftMonthKey(currentMonthKey, 1))

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!transaction) return

    if (!isValidAmount) {
      setError('Informe um valor válido maior que zero.')
      return
    }
    if (transaction.isCreditCard && parsedAmount > remaining + 0.009) {
      setError(`O valor não pode ultrapassar o saldo restante (${formatCurrency(remaining)}).`)
      return
    }

    onConfirm({
      transactionId: transaction.id,
      amountPaidNow: Math.round(parsedAmount * 100) / 100,
      paidAt,
      rolloverRemainder: isPartialCardPayment ? rolloverRemainder : false,
    })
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
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                transaction.isCreditCard
                  ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-400'
                  : 'bg-teal-100 text-teal-700 dark:bg-teal-500/20 dark:text-teal-400'
              }`}
            >
              {transaction.isCreditCard ? (
                <CreditCard className="h-5 w-5" />
              ) : (
                <CheckCircle2 className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {transaction.isCreditCard
                  ? 'Pagar fatura do cartão'
                  : transaction.type === 'income'
                    ? 'Confirmar recebimento'
                    : 'Efetivar pagamento'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {transaction.description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Resumo da conta */}
        <div className="mb-4 rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/70">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              {transaction.paidAmount && transaction.paidAmount > 0
                ? 'Saldo em aberto'
                : 'Valor previsto'}
            </span>
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              {formatCurrency(remaining)}
            </span>
          </div>
          {transaction.isCreditCard && (
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Você pode pagar o valor integral ou digitar um valor parcial abaixo.
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Valor a pagar (R$)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={amountInput}
                onChange={(e) => {
                  setAmountInput(e.target.value)
                  setError('')
                }}
                autoFocus
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-bold text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Data do pagamento
              </label>
              <input
                type="date"
                value={paidAt}
                onChange={(e) => setPaidAt(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          {/* Atalhos rápidos para cartão de crédito */}
          {transaction.isCreditCard && (
            <div className="flex flex-wrap gap-1.5">
              {[1, 0.5, 0.25].map((ratio) => {
                const val = Math.round(remaining * ratio * 100) / 100
                const label =
                  ratio === 1 ? 'Total (100%)' : ratio === 0.5 ? 'Metade (50%)' : '25%'
                return (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setAmountInput(val.toFixed(2).replace('.', ','))}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    {label} · {formatCurrency(val)}
                  </button>
                )
              })}
            </div>
          )}

          {/* Pergunta estilo Minhas Finanças quando pagamento do cartão é parcial */}
          {isPartialCardPayment && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 dark:border-blue-500/30 dark:bg-blue-950/35">
              <p className="text-xs font-semibold text-blue-900 dark:text-blue-200">
                Pagamento parcial detectado — restará {formatCurrency(remainderAfterPayment)}
              </p>
              <p className="mt-0.5 text-[11px] text-blue-800/80 dark:text-blue-300/80">
                Deseja transferir o saldo restante para a próxima fatura ({nextMonthLabel})?
              </p>

              <div className="mt-3 space-y-2">
                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-blue-200/80 bg-white p-2.5 dark:border-blue-500/25 dark:bg-slate-900">
                  <input
                    type="radio"
                    name="rolloverChoice"
                    checked={rolloverRemainder}
                    onChange={() => setRolloverRemainder(true)}
                    className="mt-0.5 text-teal-600 focus:ring-teal-600"
                  />
                  <div className="text-xs">
                    <span className="flex items-center gap-1 font-semibold text-slate-900 dark:text-white">
                      Sim, jogar {formatCurrency(remainderAfterPayment)} para {nextMonthLabel}
                      <ArrowRight className="h-3.5 w-3.5 text-teal-600" />
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Quita esta fatura pelo valor pago e soma o restante na próxima fatura.
                    </span>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
                  <input
                    type="radio"
                    name="rolloverChoice"
                    checked={!rolloverRemainder}
                    onChange={() => setRolloverRemainder(false)}
                    className="mt-0.5 text-teal-600 focus:ring-teal-600"
                  />
                  <div className="text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      Não, manter o restante em aberto nesta fatura
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      Registra o pagamento parcial e mantém {formatCurrency(remainderAfterPayment)}{' '}
                      pendente neste mês.
                    </span>
                  </div>
                </label>
              </div>
            </div>
          )}

          {error && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-700"
            >
              <CheckCircle2 className="h-4 w-4" />
              Confirmar pagamento
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
