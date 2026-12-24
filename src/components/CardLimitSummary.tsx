import { useEffect, useState } from 'react'
import { ChevronRight, CreditCard } from 'lucide-react'
import {
  cardLimitUsage,
  pickLimitCards,
  type CardLimit,
  type CardLimitsSnapshot,
} from '../logic/cardLimits'
import { BANK_DELAY_NOTE, describeBankFreshness } from '../logic/bankFreshness'
import { formatCurrency } from '../utils/format'

interface CardLimitSummaryProps {
  snapshot: CardLimitsSnapshot | null
  onOpenStatement: () => void
}

/** Painel: limite do cartão ao lado do saldo. Não entra no saldo nem na projeção. */
export function CardLimitSummary({ snapshot, onOpenStatement }: CardLimitSummaryProps) {
  // Atualiza o "há X min" sozinho.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const cards = snapshot ? pickLimitCards(snapshot.cards) : []
  if (!snapshot || cards.length === 0) return null

  // O botão "Ver fatura" cobre o bloco inteiro (after:inset-0): um só alvo para mouse e teclado.
  return (
    <section className="relative flex flex-col gap-3 overflow-hidden rounded-3xl border border-sky-500/30 bg-gradient-to-br from-sky-50 via-white to-blue-50 p-5 shadow-sm transition focus-within:ring-2 focus-within:ring-sky-500 hover:border-sky-500/70 sm:p-6 dark:border-sky-400/25 dark:from-sky-950/50 dark:via-[#0d1424] dark:to-blue-950/40">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-sky-700 dark:text-sky-300">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500 text-white shadow-sm shadow-sky-500/30">
            <CreditCard className="h-4 w-4" />
          </span>
          {cards.length > 1 ? 'Limite dos cartões' : 'Limite do cartão'}
        </h2>
        <button
          type="button"
          onClick={onOpenStatement}
          className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 outline-none after:absolute after:inset-0 after:cursor-pointer dark:text-sky-300"
        >
          Ver fatura
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      {cards.map((card, index) => (
        <CardLimitBlock
          key={card.id || index}
          card={card}
          updated={describeBankFreshness(snapshot, now)}
        />
      ))}
    </section>
  )
}

function CardLimitBlock({ card, updated }: { card: CardLimit; updated: string }) {
  const usage = cardLimitUsage(card)
  const barColor =
    usage && usage.pct >= 90
      ? 'from-rose-400 to-rose-600'
      : usage && usage.pct >= 70
        ? 'from-amber-300 to-amber-500'
        : 'from-sky-400 to-blue-600'

  return (
    <div className="flex flex-1 flex-col justify-between gap-4">
      <div>
        {card.available !== null ? (
          <p
            className={`text-4xl font-black tracking-tight sm:text-5xl ${
              card.available <= 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {formatCurrency(card.available)}
          </p>
        ) : (
          <p className="text-sm text-slate-600 dark:text-slate-300">
            O banco não informou o limite disponível.
          </p>
        )}
        <p className="mt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
          {card.available !== null && 'Disponível · '}
          {updated}
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{BANK_DELAY_NOTE}</p>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          {card.lastDigits && `Final ${card.lastDigits} · `}
          {card.name}
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white/70 px-4 py-3 dark:border-slate-700/70 dark:bg-slate-900/40">
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Limite total</p>
        <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {card.total !== null ? formatCurrency(card.total) : 'Não informado pelo banco'}
        </p>
        {usage && (
          <>
            <div
              role="progressbar"
              aria-label={`Limite usado: ${card.name}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={usage.pct}
              className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10"
            >
              <div
                className={`h-full rounded-full bg-gradient-to-r transition-all ${barColor}`}
                style={{ width: `${usage.pct}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Usado {formatCurrency(usage.used)} ({usage.pct}% do limite)
            </p>
          </>
        )}
      </div>
    </div>
  )
}
