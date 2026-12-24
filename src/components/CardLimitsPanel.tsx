import { useEffect, useState } from 'react'
import { Gauge } from 'lucide-react'
import {
  cardLimitUsage,
  pickLimitCards,
  type CardLimit,
  type CardLimitsSnapshot,
} from '../logic/cardLimits'
import { BANK_DELAY_NOTE, describeBankFreshness } from '../logic/bankFreshness'
import { formatCurrency, formatMonthLabel } from '../utils/format'

interface CardLimitsPanelProps {
  snapshot: CardLimitsSnapshot | null
  /** Mês aberto na tela: o limite é sempre o de agora, não o desse mês. */
  monthKey: string
}

function currentMonthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Topo da Fatura: limite disponível e total de cada cartão, vindos do banco. */
export function CardLimitsPanel({ snapshot, monthKey }: CardLimitsPanelProps) {
  // Atualiza o "há X min" sozinho.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  if (!snapshot) return null

  const visible = pickLimitCards(snapshot.cards)

  return (
    <section className="rounded-2xl border border-sky-200/80 bg-white px-4 py-3 shadow-xs dark:border-sky-500/25 dark:bg-[#0d1424]">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
          <Gauge className="h-4 w-4 text-sky-500" />
          {visible.length > 1 ? 'Limite dos cartões' : 'Limite do cartão'}
        </h2>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {describeBankFreshness(snapshot, now)}
        </span>
      </div>

      {snapshot.cards.length === 0 && (
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
          {snapshot.found > 0
            ? 'O banco enviou o cartão, mas sem o valor do limite.'
            : 'O banco não enviou nenhum cartão nesta conexão.'}
        </p>
      )}

      {visible.length > 0 && monthKey !== currentMonthKey(new Date(now)) && (
        <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">
          Este é o último limite lido no banco, não o de {formatMonthLabel(monthKey)}.
        </p>
      )}

      {visible.length > 0 && (
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{BANK_DELAY_NOTE}</p>
      )}

      <ul className="mt-1.5 divide-y divide-slate-200/70 empty:hidden dark:divide-white/10">
        {visible.map((card, index) => (
          <CardLimitRow key={card.id || index} card={card} />
        ))}
      </ul>
    </section>
  )
}

function CardLimitRow({ card }: { card: CardLimit }) {
  const usage = cardLimitUsage(card)
  const barColor =
    usage && usage.pct >= 90
      ? 'from-rose-400 to-rose-600'
      : usage && usage.pct >= 70
        ? 'from-amber-300 to-amber-500'
        : 'from-sky-400 to-blue-600'

  return (
    <li className="py-2">
      <p className="truncate text-xs font-semibold text-slate-600 dark:text-slate-300">
        {card.lastDigits && `Final ${card.lastDigits} · `}
        {card.name}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-x-8 gap-y-2 lg:flex-nowrap">
        <div className="flex shrink-0 flex-wrap items-end gap-x-6 gap-y-1">
          {card.available !== null && (
            <div>
              <p className="text-xs text-sky-700 dark:text-sky-300">Limite disponível</p>
              <p
                className={`text-2xl font-extrabold tracking-tight tabular-nums ${
                  card.available <= 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {formatCurrency(card.available)}
              </p>
            </div>
          )}
          {card.total !== null && (
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Limite total</p>
              <p className="text-xl font-bold tracking-tight tabular-nums text-slate-700 dark:text-slate-200">
                {formatCurrency(card.total)}
              </p>
            </div>
          )}
        </div>
        {usage && (
          <div className="w-full space-y-1.5 lg:w-auto lg:min-w-0 lg:flex-1">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Usado{' '}
              <strong className="text-sm tabular-nums text-slate-900 dark:text-white">
                {formatCurrency(usage.used)}
              </strong>{' '}
              ({usage.pct}% do limite)
            </p>
            <div
              role="progressbar"
              aria-label={`Limite usado: ${card.name}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={usage.pct}
              className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10"
            >
              <div
                className={`h-full rounded-full bg-gradient-to-r transition-all ${barColor}`}
                style={{ width: `${usage.pct}%` }}
              />
            </div>
          </div>
        )}
      </div>
      {(card.available === null || card.total === null) && (
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          O banco não informou o limite {card.available === null ? 'disponível' : 'total'}.
        </p>
      )}
    </li>
  )
}
