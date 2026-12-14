import { Loader2, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Category, CreditCardItem, Transaction } from '../types/finance'
import { explainMonth, type MonthReport } from '../services/monthReportService'
import { formatMonthLabel } from '../utils/format'

/** Botão "Explicar meu mês": uma chamada à IA por clique. */
export function MonthReportCard({
  monthKey,
  transactions,
  cardItems,
  categories,
}: {
  monthKey: string
  transactions: Transaction[]
  cardItems: CreditCardItem[]
  categories: Category[]
}) {
  const [report, setReport] = useState<MonthReport | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setReport(null)
    setError('')
  }, [monthKey])

  async function run() {
    setBusy(true)
    setError('')
    try {
      setReport(await explainMonth(monthKey, transactions, cardItems, categories))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível gerar o relatório.')
    } finally {
      setBusy(false)
    }
  }

  const section = (title: string, items: string[], dot: string) =>
    items.length > 0 && (
      <div>
        <p className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{title}</p>
        <ul className="space-y-1">
          {items.map((t, i) => (
            <li key={i} className="flex gap-2 text-sm text-slate-700 dark:text-slate-300">
              <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
              <span>{t}</span>
            </li>
          ))}
        </ul>
      </div>
    )

  return (
    <div className="rounded-2xl border border-violet-300/60 bg-gradient-to-br from-violet-50 to-white p-5 shadow-xs dark:border-violet-500/30 dark:from-violet-500/10 dark:to-[#0d1424]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
            <Sparkles className="h-4 w-4 text-violet-500" /> Relatório do mês com IA
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Compara {formatMonthLabel(monthKey)} com os 3 meses anteriores e aponta o que merece atenção.
          </p>
        </div>
        <button
          type="button"
          onClick={run}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {busy ? 'Analisando…' : report ? 'Gerar de novo' : 'Explicar meu mês'}
        </button>
      </div>
      {error && <p className="mt-3 text-sm text-rose-600 dark:text-rose-400">{error}</p>}
      {report && (
        <div className="mt-4 space-y-3">
          {report.resumo && <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">{report.resumo}</p>}
          {section('Comparando com os meses anteriores', report.destaques, 'bg-blue-500')}
          {section('Pontos de atenção', report.atencao, 'bg-amber-500')}
          {section('Sugestões', report.sugestoes, 'bg-emerald-500')}
        </div>
      )}
    </div>
  )
}
