import { CheckCircle2, CreditCard, Info, ListFilter } from 'lucide-react'
import type { CardStatementSummary, Transaction } from '../types/finance'
import { formatCurrency, formatDayWithWeekday, getDueInfo, getRemainingAmount } from '../utils/format'

interface CreditCardSpotlightProps {
  creditCards: Transaction[]
  detailedItemCount: number
  cardSummary?: CardStatementSummary | null
  onPayCard: (tx: Transaction) => void
  onOpenStatement: () => void
}

export function CreditCardSpotlight({
  creditCards,
  detailedItemCount,
  cardSummary,
  onPayCard,
  onOpenStatement,
}: CreditCardSpotlightProps) {
  if (creditCards.length === 0) return null

  return (
    <section
      className={`grid grid-cols-1 gap-3 ${creditCards.length > 1 ? 'xl:grid-cols-2' : ''}`}
    >
      {creditCards.map((card) => {
        const due = getDueInfo(card)
        const paidSoFar = card.status === 'paid' ? card.amount : (card.paidAmount ?? 0)
        const remaining = getRemainingAmount(card)
        const progress = card.amount > 0 ? Math.min(Math.round((paidSoFar / card.amount) * 100), 100) : 0
        const isPaid = card.status === 'paid'
        const isPartial = !isPaid && paidSoFar > 0

        return (
          <div
            key={card.id}
            className="relative overflow-hidden rounded-2xl border border-blue-200/80 bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 p-5 text-white shadow-md dark:border-blue-500/25"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-blue-200">
                    <CreditCard className="h-3.5 w-3.5" />
                    Cartão de Crédito
                  </span>
                  <span className="inline-flex flex-col items-center rounded-md bg-white px-2 py-0.5 shadow-xs ring-1 ring-blue-950/15">
                    <span className="text-[11px] font-black italic leading-none tracking-wider text-[#1A1F71]">
                      {(card.cardBrand || 'VISA').toUpperCase()}
                    </span>
                    <span className="mt-0.5 h-[2px] w-full rounded-full bg-[#F7B600]" />
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      isPaid
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : isPartial
                          ? 'bg-amber-500/20 text-amber-300'
                          : cardSummary?.isOpenInvoice || (detailedItemCount === 0 && due.state === 'upcoming')
                            ? 'bg-sky-500/20 text-sky-200'
                            : 'bg-rose-500/25 text-rose-200'
                    }`}
                  >
                    {isPaid
                      ? 'Fatura paga'
                      : isPartial
                        ? 'Parcialmente paga'
                        : cardSummary?.isOpenInvoice
                          ? 'Fatura aberta (prévia)'
                          : detailedItemCount === 0 && due.state === 'upcoming'
                            ? 'Fatura aberta'
                            : 'Fatura fechada'}
                  </span>
                </div>

                <div>
                  <h3 className="text-lg font-bold tracking-tight text-white">
                    {card.description}
                  </h3>
                  <p className="text-xs text-slate-300">
                    Vencimento: {formatDayWithWeekday(card.date)} ({due.label})
                  </p>
                </div>

                {card.rolloverNote && (
                  <p className="inline-flex items-center gap-1.5 rounded-lg bg-blue-500/15 px-2.5 py-1 text-xs text-blue-200">
                    <Info className="h-3.5 w-3.5 shrink-0" />
                    {card.rolloverNote}
                  </p>
                )}
              </div>

              <div className="flex flex-col items-start gap-3 sm:items-end">
                <div className="sm:text-right">
                  <p className="text-xs text-slate-400">
                    {isPartial ? 'Saldo restante da fatura' : 'Valor da fatura'}
                  </p>
                  <p className="text-2xl font-extrabold tracking-tight text-white">
                    {formatCurrency(isPartial ? remaining : card.amount)}
                  </p>
                  {isPartial && (
                    <p className="text-xs text-emerald-300">
                      Já pago: {formatCurrency(paidSoFar)} de {formatCurrency(card.amount)}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenStatement}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20"
                  >
                    <ListFilter className="h-4 w-4" />
                    {detailedItemCount > 0
                      ? `Ver fatura (${detailedItemCount} itens)`
                      : cardSummary?.isOpenInvoice
                        ? 'Ver resumo da fatura'
                        : 'Detalhar fatura'}
                  </button>

                  {isPaid ? (
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 px-3.5 py-2.5 text-xs font-semibold text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      Pagamento efetivado
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onPayCard(card)}
                      className="inline-flex items-center gap-2 rounded-xl bg-teal-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-teal-400"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Pagar fatura / Pagamento parcial
                    </button>
                  )}
                </div>
              </div>
            </div>

            {isPartial && (
              <div className="mt-4">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-teal-400 transition-all"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )
      })}
    </section>
  )
}
