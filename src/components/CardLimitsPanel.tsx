import { useEffect, useState } from 'react'
import { EyeOff, Gauge } from 'lucide-react'
import { useHiddenCards } from '../hooks/useHiddenCards'
import {
  cardKey,
  cardLimitUsage,
  splitHiddenCards,
  type CardLimit,
  type CardLimitsSnapshot,
} from '../logic/cardLimits'
import { formatUpdatedAgo } from '../logic/projectedBalance'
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

  const { hiddenKeys, hide, showAll } = useHiddenCards()

  if (!snapshot) return null

  const { visible, hidden } = splitHiddenCards(snapshot.cards, hiddenKeys)
  const showHidden = (
    <button
      type="button"
      onClick={showAll}
      className="text-xs font-semibold text-sky-700 py-1 underline-offset-2 hover:underline dark:text-sky-300"
    >
      Mostrar cartões ocultos ({hidden.length})
    </button>
  )
  // Todos ocultos: só a opção de desfazer.
  if (visible.length === 0 && hidden.length > 0) return <div className="px-1">{showHidden}</div>

  return (
    <section className="rounded-2xl border border-sky-200/80 bg-white px-4 py-3 shadow-xs dark:border-sky-500/25 dark:bg-[#0d1424]">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
          <Gauge className="h-4 w-4 text-sky-500" />
          {visible.length > 1 ? 'Limite dos cartões agora' : 'Limite do cartão agora'}
        </h2>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          {hidden.length > 0 && showHidden}
          <span>atualizado {formatUpdatedAgo(snapshot.fetchedAt, now)}</span>
        </div>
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
          Este é o limite atual no banco, não o de {formatMonthLabel(monthKey)}.
        </p>
      )}

      <ul className="mt-1.5 divide-y divide-slate-200/70 empty:hidden dark:divide-white/10">
        {visible.map((card, index) => (
          <CardLimitRow key={card.id || index} card={card} onHide={() => hide(cardKey(card))} />
        ))}
      </ul>
    </section>
  )
}

function CardLimitRow({ card, onHide }: { card: CardLimit; onHide: () => void }) {
  const usage = cardLimitUsage(card)
  const barColor =
    usage && usage.pct >= 90
      ? 'from-rose-400 to-rose-600'
      : usage && usage.pct >= 70
        ? 'from-amber-300 to-amber-500'
        : 'from-sky-400 to-blue-600'

  // Celular: nome e Ocultar em cima, valores e barra embaixo. Tela larga: uma linha só.
  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-1 py-2 2xl:flex-nowrap">
      <p className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-600 dark:text-slate-300 2xl:w-80 2xl:flex-none">
        {card.lastDigits && `Final ${card.lastDigits} · `}
        {card.name}
      </p>
      <button
        type="button"
        onClick={onHide}
        aria-label={`Ocultar ${card.name}${card.lastDigits && ` final ${card.lastDigits}`}`}
        className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-2 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10 2xl:order-last 2xl:py-1"
      >
        <EyeOff className="h-3.5 w-3.5" />
        Ocultar
      </button>
      <div className="flex w-full flex-wrap items-baseline gap-x-5 gap-y-1 2xl:w-auto 2xl:shrink-0 2xl:flex-nowrap">
        {card.available !== null && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Disponível{' '}
            <strong
              className={`text-lg font-extrabold tabular-nums ${
                card.available <= 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {formatCurrency(card.available)}
            </strong>
          </p>
        )}
        {card.total !== null && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Total{' '}
            <strong className="text-sm font-bold tabular-nums text-slate-700 dark:text-slate-200">
              {formatCurrency(card.total)}
            </strong>
          </p>
        )}
      </div>
      {usage && (
        <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 2xl:min-w-0 2xl:flex-1 2xl:flex-nowrap">
          <div
            role="progressbar"
            aria-label={`Limite usado: ${card.name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={usage.pct}
            className="h-1.5 min-w-24 flex-1 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10"
          >
            <div
              className={`h-full rounded-full bg-gradient-to-r transition-all ${barColor}`}
              style={{ width: `${usage.pct}%` }}
            />
          </div>
          <p className="shrink-0 text-xs text-slate-600 dark:text-slate-300">
            Usado <strong className="tabular-nums">{formatCurrency(usage.used)}</strong> (
            {usage.pct}%)
          </p>
        </div>
      )}
      {(card.available === null || card.total === null) && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          O banco não informou o limite {card.available === null ? 'disponível' : 'total'}.
        </p>
      )}
    </li>
  )
}
