import {
  AlertTriangle,
  Copy,
  EyeOff,
  Loader2,
  Repeat,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  detectHiddenExpenses,
  fromCents,
  type HiddenExpenseKind,
} from '../logic/hiddenExpenses'
import {
  analyzeHiddenExpensesWithAi,
  type CutDifficulty,
  type CutPriority,
  type HiddenExpensesAiAnalysis,
  type QualityImpact,
} from '../services/hiddenExpensesAiService'
import type { Category, CreditCardItem, Transaction } from '../types/finance'
import { formatCurrency, formatMonthLabel } from '../utils/format'

type FilterKind = 'all' | HiddenExpenseKind

interface HiddenExpensesViewProps {
  monthKey: string
  transactions: Transaction[]
  cardItems: CreditCardItem[]
  categories: Category[]
}

const KIND_META: Record<
  HiddenExpenseKind,
  { label: string; badgeClass: string }
> = {
  subscription: {
    label: 'Assinatura / Recorrente',
    badgeClass: 'bg-blue-500/15 text-blue-600 dark:text-blue-300',
  },
  duplicate: {
    label: 'Possível duplicidade',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  fee: {
    label: 'Tarifa / Juros / IOF',
    badgeClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-300',
  },
  category_spike: {
    label: 'Alta fora do padrão',
    badgeClass: 'bg-violet-500/15 text-violet-600 dark:text-violet-300',
  },
}

const DIFF_BADGE: Record<CutDifficulty, { label: string; cls: string }> = {
  facil: { label: 'Fácil', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
  media: { label: 'Média', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  dificil: { label: 'Difícil', cls: 'bg-rose-500/15 text-rose-600 dark:text-rose-300' },
}

const IMPACT_BADGE: Record<QualityImpact, { label: string; cls: string }> = {
  baixo: { label: 'Baixo', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
  medio: { label: 'Médio', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  alto: { label: 'Alto', cls: 'bg-rose-500/15 text-rose-600 dark:text-rose-300' },
}

const PRIO_BADGE: Record<CutPriority, { label: string; cls: string }> = {
  alta: { label: 'Alta', cls: 'bg-rose-500/15 text-rose-600 dark:text-rose-300' },
  media: { label: 'Média', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  baixa: { label: 'Baixa', cls: 'bg-slate-500/15 text-slate-600 dark:text-slate-300' },
}

export function HiddenExpensesView({
  monthKey,
  transactions,
  cardItems,
  categories,
}: HiddenExpensesViewProps) {
  const [filterKind, setFilterKind] = useState<FilterKind>('all')
  const [aiAnalysis, setAiAnalysis] = useState<HiddenExpensesAiAnalysis | null>(null)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiError, setAiError] = useState('')

  const report = useMemo(
    () => detectHiddenExpenses(monthKey, transactions, cardItems, categories),
    [monthKey, transactions, cardItems, categories],
  )

  useEffect(() => {
    setAiAnalysis(null)
    setAiError('')
  }, [monthKey])

  const evalMap = useMemo(() => {
    const m = new Map<string, HiddenExpensesAiAnalysis['evaluations'][number]>()
    for (const ev of aiAnalysis?.evaluations ?? []) m.set(ev.findingId, ev)
    return m
  }, [aiAnalysis])

  const filteredFindings = useMemo(
    () =>
      filterKind === 'all'
        ? report.findings
        : report.findings.filter((f) => f.kind === filterKind),
    [report.findings, filterKind],
  )

  const counts = useMemo(() => {
    const c = { all: report.findings.length, subscription: 0, duplicate: 0, fee: 0, category_spike: 0 }
    for (const f of report.findings) c[f.kind] += 1
    return c
  }, [report.findings])

  async function handleRunAi() {
    setAiBusy(true)
    setAiError('')
    try {
      const result = await analyzeHiddenExpensesWithAi(report)
      setAiAnalysis(result)
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Não foi possível concluir a análise com IA.')
    } finally {
      setAiBusy(false)
    }
  }

  const feesAndDupsCents = report.feesMonthlyCents + report.duplicatesMonthlyCents

  return (
    <div className="space-y-5">
      {/* Cabeçalho contextual + botão de IA */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-[#0d1424] sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
            <EyeOff className="h-5 w-5 text-violet-500" />
            Radar de Gastos Ocultos — {formatMonthLabel(monthKey)}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Detecção automática em código de assinaturas, cobranças duplicadas, tarifas/juros e
            categorias acima da média.
          </p>
        </div>

        <button
          type="button"
          disabled={aiBusy || report.findings.length === 0}
          onClick={() => void handleRunAi()}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-violet-600/20 transition hover:bg-violet-500 disabled:opacity-50"
        >
          {aiBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {aiBusy
            ? 'Analisando achados...'
            : aiAnalysis
              ? 'Reanalisar com IA'
              : 'Analisar com IA (Plano 30 dias)'}
        </button>
      </section>

      {aiError && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{aiError}</span>
        </div>
      )}

      {/* 3 Cards KPI */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800/80 dark:bg-[#0d1424]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Assinaturas & Recorrentes</span>
            <Repeat className="h-4 w-4 text-blue-500" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {formatCurrency(fromCents(report.subscriptionsMonthlyCents))}
            <span className="text-xs font-medium text-slate-400">/mês</span>
          </p>
          <p className="mt-1 text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {formatCurrency(fromCents(report.subscriptionsAnnualCents))}/ano · {counts.subscription}{' '}
            {counts.subscription === 1 ? 'item' : 'itens'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800/80 dark:bg-[#0d1424]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Tarifas, Juros & Duplicidades</span>
            <ShieldAlert className="h-4 w-4 text-rose-500" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-rose-600 dark:text-rose-400">
            {formatCurrency(fromCents(feesAndDupsCents))}
            <span className="text-xs font-medium text-slate-400">/mês</span>
          </p>
          <p className="mt-1 text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {counts.fee} tarifa(s)/juros · {counts.duplicate} possível(is) duplicidade(s)
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/70 to-white p-4 shadow-xs dark:border-emerald-500/25 dark:from-emerald-500/10 dark:to-[#0d1424]">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
            <span>Economia potencial (IA)</span>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
            {aiAnalysis
              ? formatCurrency(fromCents(aiAnalysis.totalSavingsMonthlyCents))
              : '—'}
            {aiAnalysis && <span className="text-xs font-medium text-emerald-500/80">/mês</span>}
          </p>
          <p className="mt-1 text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {aiAnalysis
              ? `${formatCurrency(fromCents(aiAnalysis.totalSavingsAnnualCents))}/ano estimados`
              : 'Clique em "Analisar com IA" para estimar economia'}
          </p>
        </div>
      </section>

      {/* Resumo executivo da IA */}
      {aiAnalysis?.resumo && (
        <section className="rounded-2xl border border-violet-300/60 bg-violet-50/70 p-4 text-sm text-slate-800 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-slate-200">
          <p className="font-medium leading-relaxed">{aiAnalysis.resumo}</p>
        </section>
      )}

      {/* Filtros por tipo */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: `Todos (${counts.all})` },
            { id: 'subscription', label: `Assinaturas (${counts.subscription})` },
            { id: 'fee', label: `Tarifas & Juros (${counts.fee})` },
            { id: 'duplicate', label: `Duplicidades (${counts.duplicate})` },
            { id: 'category_spike', label: `Altas por categoria (${counts.category_spike})` },
          ] as Array<{ id: FilterKind; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterKind(tab.id)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              filterKind === tab.id
                ? 'bg-blue-600 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#0d1424] dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tabela estruturada dos achados */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800/80 dark:bg-[#0d1424]">
        {filteredFindings.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <Copy className="mb-3 h-8 w-8 text-slate-300 dark:text-slate-700" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Nenhum gasto oculto encontrado neste filtro para {formatMonthLabel(monthKey)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Importe sua fatura em PDF ou navegue para meses com lançamentos detalhados.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-[#090f1d] dark:text-slate-400">
                  <th className="px-4 py-3">Achado / Categoria</th>
                  <th className="px-4 py-3 text-right">Mensal est.</th>
                  <th className="px-4 py-3 text-right">Anual est.</th>
                  <th className="px-4 py-3 text-right">Economia (IA)</th>
                  <th className="px-4 py-3 text-center">Dificuldade</th>
                  <th className="px-4 py-3 text-center">Impacto</th>
                  <th className="px-4 py-3 text-center">Prioridade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredFindings.map((f) => {
                  const meta = KIND_META[f.kind]
                  const ev = evalMap.get(f.id)
                  return (
                    <tr
                      key={f.id}
                      className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                    >
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {f.label}
                          </span>
                          <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {f.categoryName} · {f.detail}
                        </p>
                        {ev?.tip && (
                          <p className="mt-1 text-[11px] font-medium text-violet-700 dark:text-violet-300">
                            Dica IA: {ev.tip}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatCurrency(fromCents(f.monthlyCents))}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                        {formatCurrency(fromCents(f.annualCents))}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {ev ? formatCurrency(fromCents(ev.savingsMonthlyCents)) : '—'}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {ev ? (
                          <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${DIFF_BADGE[ev.difficulty].cls}`}>
                            {DIFF_BADGE[ev.difficulty].label}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {ev ? (
                          <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${IMPACT_BADGE[ev.qualityOfLifeImpact].cls}`}>
                            {IMPACT_BADGE[ev.qualityOfLifeImpact].label}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {ev ? (
                          <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${PRIO_BADGE[ev.priority].cls}`}>
                            {PRIO_BADGE[ev.priority].label}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Plano de 30 dias em 4 cards estruturados */}
      {aiAnalysis && aiAnalysis.plan30Days.length > 0 && (
        <section className="space-y-3">
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
            <Sparkles className="h-4 w-4 text-violet-500" />
            Plano de 30 dias para gastar menos
          </h3>
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-4">
            {aiAnalysis.plan30Days.map((week) => (
              <div
                key={week.semana}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800/80 dark:bg-[#0d1424]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-violet-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-violet-700 dark:text-violet-300">
                      Semana {week.semana}
                    </span>
                    {week.metaEconomiaCents > 0 && (
                      <span className="text-[11px] font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        Meta: {formatCurrency(fromCents(week.metaEconomiaCents))}
                      </span>
                    )}
                  </div>
                  <h4 className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
                    {week.titulo}
                  </h4>
                  <ul className="mt-2 space-y-1.5">
                    {week.acoes.map((acao, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300"
                      >
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500" />
                        <span>{acao}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Aviso obrigatório */}
      <p className="text-center text-[11px] text-slate-400 dark:text-slate-500">
        Estimativa gerada automaticamente, não é consultoria financeira.
      </p>
    </div>
  )
}
