import { AlertTriangle, Check, PiggyBank, Pencil } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Category, CreditCardItem, Transaction } from '../types/finance'
import { formatCurrency } from '../utils/format'
import { budgetTotals, computeBudgets, type BudgetLevel, type BudgetRow } from '../logic/budget'
import { CategoryIcon } from './CategoryIcon'

const BAR: Record<BudgetLevel, string> = { ok: 'bg-emerald-500', warn: 'bg-amber-400', over: 'bg-rose-500' }
const TEXT: Record<BudgetLevel, string> = {
  ok: 'text-emerald-600 dark:text-emerald-400',
  warn: 'text-amber-600 dark:text-amber-300',
  over: 'text-rose-600 dark:text-rose-400',
}
const CARD = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-[#0d1424]'

function pct(n: number) {
  return `${Math.round(n)}%`
}

function UsageBar({ row }: { row: Pick<BudgetRow, 'usedPct' | 'level' | 'paid' | 'limit'> }) {
  const paidPct = row.limit > 0 ? Math.min(100, (row.paid / row.limit) * 100) : 0
  const usedPct = Math.min(100, row.usedPct)
  return (
    <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
      {/* claro = previsto (pago + a pagar); forte = já pago */}
      <div className={`absolute inset-y-0 left-0 rounded-full opacity-40 ${BAR[row.level]}`} style={{ width: `${usedPct}%` }} />
      <div className={`absolute inset-y-0 left-0 rounded-full ${BAR[row.level]}`} style={{ width: `${paidPct}%` }} />
    </div>
  )
}

/** Cartão pequeno no Painel. */
export function BudgetMiniCard({
  monthTransactions,
  categories,
  monthCardItems,
  onOpen,
}: {
  monthTransactions: Transaction[]
  categories: Category[]
  monthCardItems: CreditCardItem[]
  onOpen: () => void
}) {
  const rows = useMemo(
    () => computeBudgets(monthTransactions, categories, monthCardItems),
    [monthTransactions, categories, monthCardItems],
  )
  const total = budgetTotals(rows)
  if (rows.length === 0) {
    return (
      <button
        type="button"
        onClick={onOpen}
        className={`${CARD} flex w-full items-center gap-3 text-left transition hover:border-blue-400/60`}
      >
        <PiggyBank className="h-5 w-5 shrink-0 text-blue-500" />
        <span className="text-sm text-slate-600 dark:text-slate-300">
          <strong className="text-slate-900 dark:text-white">Orçamentos:</strong> defina quanto quer gastar por categoria
          no mês.
        </span>
      </button>
    )
  }
  return (
    <div className={CARD}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
          <PiggyBank className="h-4 w-4 text-blue-500" /> Orçamentos do mês
        </h2>
        <button type="button" onClick={onOpen} className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400">
          Ver tudo
        </button>
      </div>
      <ul className="space-y-3">
        {rows.slice(0, 4).map((r) => (
          <li key={r.category.id}>
            <div className="mb-1 flex items-center justify-between gap-2 text-sm">
              <span className="truncate text-slate-700 dark:text-slate-200">{r.category.name}</span>
              <span className={`shrink-0 text-xs font-semibold ${TEXT[r.level]}`}>
                {formatCurrency(r.committed)} de {formatCurrency(r.limit)}
              </span>
            </div>
            <UsageBar row={r} />
          </li>
        ))}
      </ul>
      {total.attention > 0 && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300">
          <AlertTriangle className="h-3.5 w-3.5" />
          {total.attention === 1 ? '1 categoria perto ou acima do limite' : `${total.attention} categorias perto ou acima do limite`}
        </p>
      )}
    </div>
  )
}

/** Tela inteira de Orçamentos: resumo, tabela e edição dos limites. */
export function BudgetsView({
  monthTransactions,
  categories,
  monthCardItems,
  monthLabel,
  onSetBudget,
}: {
  monthTransactions: Transaction[]
  categories: Category[]
  monthCardItems: CreditCardItem[]
  monthLabel: string
  onSetBudget: (categoryId: string, value: number | null) => void
}) {
  const [editing, setEditing] = useState(false)
  const rows = useMemo(
    () => computeBudgets(monthTransactions, categories, monthCardItems),
    [monthTransactions, categories, monthCardItems],
  )
  const total = budgetTotals(rows)
  const expenseCats = categories.filter((c) => c.type === 'expense' && c.active)

  const spentNoBudget = useMemo(() => {
    const withBudget = new Set(rows.map((r) => r.category.id))
    const tx = monthTransactions
      .filter((t) => t.type === 'expense' && !t.isCreditCard && !withBudget.has(t.categoryId))
      .reduce((s, t) => s + t.amount, 0)
    const card = monthCardItems.filter((it) => !withBudget.has(it.categoryId)).reduce((s, it) => s + it.amount, 0)
    return tx + card
  }, [rows, monthTransactions, monthCardItems])

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Orçado no mês', value: total.limit, cls: 'text-slate-900 dark:text-white' },
          { label: 'Já pago', value: total.paid, cls: 'text-teal-600 dark:text-teal-300' },
          { label: 'Previsto (pago + a pagar)', value: total.committed, cls: TEXT[total.level] },
          {
            label: total.forecastBalance >= 0 ? 'Ainda pode gastar' : 'Vai passar do orçado',
            value: Math.abs(total.forecastBalance),
            cls: total.forecastBalance >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400',
          },
        ].map((k) => (
          <div key={k.label} className={CARD}>
            <p className="text-xs text-slate-500 dark:text-slate-400">{k.label}</p>
            <p className={`mt-1 text-lg font-extrabold tracking-tight ${k.cls}`}>{formatCurrency(k.value)}</p>
          </div>
        ))}
      </div>

      <div className={CARD}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Orçamento por categoria · {monthLabel}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Barra forte = já pago; parte clara = o que ainda vai vencer. Amarelo a partir de 80%, vermelho ao passar do
              limite. Compras da fatura do cartão contam na categoria de cada compra. O limite vale para todos os meses.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-500"
          >
            {editing ? <Check className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
            {editing ? 'Pronto' : 'Definir limites'}
          </button>
        </div>

        {editing ? (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {expenseCats.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-2.5">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white"
                  style={{ backgroundColor: c.color }}
                >
                  <CategoryIcon name={c.icon} className="h-4 w-4" />
                </span>
                <span className="flex-1 truncate text-sm text-slate-800 dark:text-slate-200">{c.name}</span>
                <label className="flex items-center gap-1.5 text-sm text-slate-500">
                  R$
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="10"
                    placeholder="sem limite"
                    defaultValue={c.monthlyBudget ?? ''}
                    onBlur={(e) => {
                      const v = Number(e.target.value.replace(',', '.'))
                      if ((Number.isFinite(v) ? v : 0) !== (c.monthlyBudget ?? 0)) onSetBudget(c.id, Number.isFinite(v) ? v : null)
                    }}
                    className="w-28 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-right text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    aria-label={`Limite mensal de ${c.name}`}
                  />
                </label>
              </li>
            ))}
          </ul>
        ) : rows.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Nenhum orçamento ainda. Toque em <strong>Definir limites</strong> e coloque quanto quer gastar por mês em cada
            categoria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 dark:text-slate-400">
                  <th className="pb-2 font-medium">Categoria</th>
                  <th className="pb-2 text-right font-medium">Orçamento</th>
                  <th className="pb-2 text-right font-medium">Já pago</th>
                  <th className="pb-2 text-right font-medium">Saldo atual</th>
                  <th className="w-40 pb-2 pl-4 font-medium">Utilização</th>
                  <th className="pb-2 text-right font-medium">Saldo previsto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((r) => (
                  <tr key={r.category.id}>
                    <td className="py-2.5">
                      <span className="flex items-center gap-2">
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white"
                          style={{ backgroundColor: r.category.color }}
                        >
                          <CategoryIcon name={r.category.icon} className="h-3.5 w-3.5" />
                        </span>
                        <span className="font-medium text-slate-800 dark:text-slate-200">{r.category.name}</span>
                      </span>
                    </td>
                    <td className="text-right text-slate-700 dark:text-slate-300">{formatCurrency(r.limit)}</td>
                    <td className="text-right text-slate-700 dark:text-slate-300">{formatCurrency(r.paid)}</td>
                    <td className={`text-right font-semibold ${r.currentBalance < 0 ? TEXT.over : 'text-slate-900 dark:text-white'}`}>
                      {formatCurrency(r.currentBalance)}
                    </td>
                    <td className="pl-4">
                      <div className="flex items-center gap-2">
                        <UsageBar row={r} />
                        <span className={`w-10 shrink-0 text-right text-xs font-bold ${TEXT[r.level]}`}>{pct(r.usedPct)}</span>
                      </div>
                    </td>
                    <td className={`text-right font-semibold ${TEXT[r.level]}`}>{formatCurrency(r.forecastBalance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!editing && rows.length > 0 && spentNoBudget > 0 && (
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Gastos em categorias sem orçamento neste mês: {formatCurrency(spentNoBudget)}.
          </p>
        )}
      </div>
    </div>
  )
}
