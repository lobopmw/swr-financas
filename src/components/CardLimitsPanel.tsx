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
      className="text-xs font-semibold text-sky-700 underline-offset-2 hover:underline dark:text-sky-300"
    >
      Mostrar cartões ocultos ({hidden.length})
    </button>
  )
  // Todos ocultos: só a opção de desfazer.
  if (visible.length === 0 && hidden.length > 0) return <div className="px-1">{showHidden}</div>

  return (
    <section className="rounded-2xl border border-sky-200/80 bg-white p-5 shadow-xs dark:border-sky-500/25 dark:bg-[#0d1424]">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="inline-flex items-center gap-2 text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-md shadow-sky-500/35">
            <Gauge className="h-4 w-4" />
          </span>
          {visible.length > 1 ? 'Limite dos cartões agora' : 'Limite do cartão agora'}
        </h2>
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
          atualizado {formatUpdatedAgo(snapshot.fetchedAt, now)}
        </span>
      </div>

      {snapshot.cards.length === 0 && (
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
          {snapshot.found > 0
            ? 'O banco enviou o cartão, mas sem o valor do limite.'
            : 'O banco não enviou nenhum cartão nesta conexão.'}
        </p>
      )}

      {visible.length > 0 && monthKey !== currentMonthKey(new Date(now)) && (
        <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">
          Este é o limite atual no banco, não o de {formatMonthLabel(monthKey)}.
        </p>
      )}

      <ul className="mt-4 space-y-4 empty:hidden">
        {visible.map((card, index) => (
          <CardLimitRow key={card.id || index} card={card} onHide={() => hide(cardKey(card))} />
        ))}
      </ul>

      {hidden.length > 0 && <div className="mt-4">{showHidden}</div>}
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

  return (
    <li className="border-t border-slate-200/70 pt-4 first:border-t-0 first:pt-0 dark:border-white/10">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
          {card.name}
          {card.lastDigits && ` · final ${card.lastDigits}`}
        </p>
        <button
          type="button"
          onClick={onHide}
          aria-label={`Ocultar ${card.name}${card.lastDigits && ` final ${card.lastDigits}`}`}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
        >
          <EyeOff className="h-3.5 w-3.5" />
          Ocultar
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-end gap-x-10 gap-y-3">
        {card.available !== null && (
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
              Limite disponível
            </p>
            <p
              className={`mt-1 text-3xl font-extrabold tracking-tight tabular-nums ${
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
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Limite total
            </p>
            <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-slate-700 dark:text-slate-200">
              {formatCurrency(card.total)}
            </p>
          </div>
        )}
      </div>

      {usage && (
        <div className="mt-3 space-y-1.5">
          <div
            role="progressbar"
            aria-label={`Limite usado: ${card.name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={usage.pct}
            className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10"
          >
            <div
              className={`h-full rounded-full bg-gradient-to-r transition-all ${barColor}`}
              style={{ width: `${usage.pct}%` }}
            />
          </div>
          <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Usado: <strong className="tabular-nums">{formatCurrency(usage.used)}</strong> ({usage.pct}% do
            limite)
          </p>
        </div>
      )}
      {(card.available === null || card.total === null) && (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          O banco não informou o limite {card.available === null ? 'disponível' : 'total'}.
        </p>
      )}
    </li>
  )
}
