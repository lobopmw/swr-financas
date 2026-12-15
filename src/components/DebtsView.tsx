import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Landmark,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  compareDebtStrategies,
  compoundAnnualBpsFromMonthly,
  DEBT_TYPE_LABELS,
  formatBpsPercent,
  isEmergencyDebtType,
  percentToBps,
  type DebtStrategyId,
} from '../logic/debtPayoff'
import { fromCents, toCents } from '../logic/hiddenExpenses'
import {
  explainDebtStrategiesWithAi,
  type DebtPayoffAiAdvice,
} from '../services/debtPayoffAiService'
import type { Debt, DebtType } from '../types/finance'
import { formatCurrency, formatMonthLabel } from '../utils/format'

interface DebtsViewProps {
  monthKey: string
  debts: Debt[]
  onSaveDebt: (debt: Omit<Debt, 'id' | 'createdAt'>, editingId?: string) => void
  onDeleteDebt: (id: string) => void
}

function parseBrNumber(raw: string): number {
  const clean = raw.replace(/\./g, '').replace(',', '.').trim()
  const num = Number(clean)
  return Number.isFinite(num) ? num : NaN
}

export function DebtsView({ monthKey, debts, onSaveDebt, onDeleteDebt }: DebtsViewProps) {
  const [extraInput, setExtraInput] = useState('500,00')
  const [selectedStrategy, setSelectedStrategy] = useState<DebtStrategyId>('avalanche')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [type, setType] = useState<DebtType>('rotativo_cartao')
  const [balanceInput, setBalanceInput] = useState('')
  const [rateInput, setRateInput] = useState('')
  const [cetInput, setCetInput] = useState('')
  const [minInput, setMinInput] = useState('')
  const [dueDayInput, setDueDayInput] = useState('10')
  const [formError, setFormError] = useState('')

  const [aiAdvice, setAiAdvice] = useState<DebtPayoffAiAdvice | null>(null)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiError, setAiError] = useState('')

  const extraCents = useMemo(() => {
    const n = parseBrNumber(extraInput)
    return Number.isFinite(n) && n > 0 ? toCents(n) : 0
  }, [extraInput])

  const comparison = useMemo(
    () => compareDebtStrategies(debts, extraCents, monthKey),
    [debts, extraCents, monthKey],
  )

  const activeStrategyResult = comparison.strategies[selectedStrategy]

  function resetForm() {
    setEditingId(null)
    setName('')
    setType('rotativo_cartao')
    setBalanceInput('')
    setRateInput('')
    setCetInput('')
    setMinInput('')
    setDueDayInput('10')
    setFormError('')
  }

  function openNewForm() {
    resetForm()
    setShowForm(true)
  }

  function openEditForm(d: Debt) {
    setEditingId(d.id)
    setName(d.name)
    setType(d.type)
    setBalanceInput(fromCents(d.balanceCents).toFixed(2).replace('.', ','))
    setRateInput((d.monthlyRateBps / 100).toFixed(2).replace('.', ','))
    setCetInput(d.cetAnnualBps ? (d.cetAnnualBps / 100).toFixed(2).replace('.', ',') : '')
    setMinInput(fromCents(d.minimumPaymentCents).toFixed(2).replace('.', ','))
    setDueDayInput(String(d.dueDay))
    setFormError('')
    setShowForm(true)
  }

  function handleSubmitForm(e: React.FormEvent) {
    e.preventDefault()
    const cleanName = name.trim()
    const bal = parseBrNumber(balanceInput)
    const rate = parseBrNumber(rateInput)
    const cet = cetInput.trim() ? parseBrNumber(cetInput) : NaN
    const min = parseBrNumber(minInput)
    const dueDay = Math.round(Number(dueDayInput))

    if (!cleanName) return setFormError('Informe o nome da dívida.')
    if (!Number.isFinite(bal) || bal <= 0) return setFormError('Informe um saldo devedor maior que zero.')
    if (!Number.isFinite(rate) || rate < 0) return setFormError('Informe a taxa de juros ao mês (%).')
    if (!Number.isFinite(min) || min <= 0) return setFormError('Informe o pagamento mínimo mensal (R$).')
    if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) {
      return setFormError('Dia de vencimento deve estar entre 1 e 31.')
    }

    onSaveDebt(
      {
        name: cleanName,
        type,
        balanceCents: toCents(bal),
        monthlyRateBps: percentToBps(rate),
        cetAnnualBps: Number.isFinite(cet) && cet > 0 ? percentToBps(cet) : undefined,
        minimumPaymentCents: toCents(min),
        dueDay,
      },
      editingId ?? undefined,
    )
    setAiAdvice(null)
    setShowForm(false)
    resetForm()
  }

  async function handleAskAi() {
    setAiBusy(true)
    setAiError('')
    try {
      const advice = await explainDebtStrategiesWithAi(comparison)
      setAiAdvice(advice)
      setSelectedStrategy(advice.recommendedStrategy)
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Não foi possível gerar a recomendação.')
    } finally {
      setAiBusy(false)
    }
  }

  const emergencyDebts = debts.filter((d) => d.balanceCents > 0 && isEmergencyDebtType(d.type))

  return (
    <div className="space-y-5">
      {/* Barra superior: valor extra mensal + botão cadastrar */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-[#0d1424] lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
            <Landmark className="h-5 w-5 text-blue-500" />
            Simulador de Quitação de Dívidas
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Compare Bola de Neve, Avalanche e Híbrida com aritmética exata em centavos. Rotativo do
            cartão e cheque especial entram sempre em 1º lugar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-700 dark:bg-[#090f1d]">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Extra mensal (R$):
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={extraInput}
              onChange={(e) => {
                setExtraInput(e.target.value)
                setAiAdvice(null)
              }}
              className="w-24 bg-transparent text-right text-sm font-bold tabular-nums text-slate-900 outline-none dark:text-white"
            />
          </div>

          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-600/20 transition hover:bg-blue-500"
          >
            <Plus className="h-4 w-4" />
            Cadastrar dívida
          </button>
        </div>
      </section>

      {/* Alerta brasileiro para Rotativo / Cheque Especial */}
      {emergencyDebts.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
          <div>
            <p className="font-bold">
              Prioridade máxima ativa: {emergencyDebts.map((d) => d.name).join(', ')}
            </p>
            <p className="mt-0.5 opacity-90">
              No Brasil, rotativo do cartão e cheque especial têm os maiores CETs do mercado e
              entram automaticamente em 1º lugar em todas as estratégias abaixo.
            </p>
          </div>
        </div>
      )}

      {/* Formulário de cadastro/edição */}
      {showForm && (
        <form
          onSubmit={handleSubmitForm}
          className="rounded-2xl border border-blue-300/70 bg-white p-5 shadow-xs dark:border-blue-500/30 dark:bg-[#0d1424]"
        >
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {editingId ? 'Editar dívida' : 'Nova dívida'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false)
                resetForm()
              }}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Nome da dívida
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Rotativo Banco do Brasil, Empréstimo"
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Tipo
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as DebtType)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
              >
                {(Object.keys(DEBT_TYPE_LABELS) as DebtType[]).map((k) => (
                  <option key={k} value={k}>
                    {DEBT_TYPE_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Dia de vencimento
              </label>
              <input
                type="number"
                min={1}
                max={31}
                value={dueDayInput}
                onChange={(e) => setDueDayInput(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Saldo devedor (R$)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={balanceInput}
                onChange={(e) => setBalanceInput(e.target.value)}
                placeholder="2663,26"
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold tabular-nums text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Juros nominais (% a.m.)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={rateInput}
                onChange={(e) => setRateInput(e.target.value)}
                placeholder="13,76"
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                CET anual (% a.a. · opcional)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={cetInput}
                onChange={(e) => setCetInput(e.target.value)}
                placeholder="501,23"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Pagamento mínimo (R$/mês)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={minInput}
                onChange={(e) => setMinInput(e.target.value)}
                placeholder="450,00"
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold tabular-nums text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
              />
            </div>
          </div>

          {formError && <p className="mt-2 text-xs font-medium text-rose-500">{formError}</p>}

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false)
                resetForm()
              }}
              className="rounded-xl px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500"
            >
              {editingId ? 'Salvar alterações' : 'Adicionar dívida'}
            </button>
          </div>
        </form>
      )}

      {/* Lista de dívidas cadastradas */}
      {debts.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-xs dark:border-slate-800/80 dark:bg-[#0d1424]">
          <Landmark className="mb-3 h-9 w-9 text-slate-300 dark:text-slate-700" />
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Nenhuma dívida cadastrada ainda
          </p>
          <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
            Cadastre suas dívidas (rotativo, parcelamentos, empréstimos ou financiamentos) para
            simular a ordem mais barata de quitação.
          </p>
          <button
            type="button"
            onClick={openNewForm}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500"
          >
            <Plus className="h-4 w-4" />
            Cadastrar primeira dívida
          </button>
        </section>
      ) : (
        <>
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800/80 dark:bg-[#0d1424]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Dívidas cadastradas ({debts.length})
              </h3>
              <div className="flex flex-wrap gap-3 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                <span>
                  Saldo total:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {formatCurrency(fromCents(comparison.totalBalanceCents))}
                  </strong>
                </span>
                <span>
                  Mínimos:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {formatCurrency(fromCents(comparison.totalMinimumsCents))}/mês
                  </strong>
                </span>
                <span>
                  Orçamento total:{' '}
                  <strong className="text-blue-600 dark:text-blue-400">
                    {formatCurrency(fromCents(comparison.totalMonthlyBudgetCents))}/mês
                  </strong>
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-[#090f1d] dark:text-slate-400">
                    <th className="px-4 py-2.5">Dívida</th>
                    <th className="px-4 py-2.5 text-right">Saldo</th>
                    <th className="px-4 py-2.5 text-right">Juros a.m.</th>
                    <th className="px-4 py-2.5 text-right">CET / Anual</th>
                    <th className="px-4 py-2.5 text-right">Mínimo/mês</th>
                    <th className="px-4 py-2.5 text-center">Venc.</th>
                    <th className="px-4 py-2.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {debts.map((d) => {
                    const emerg = isEmergencyDebtType(d.type)
                    const annualEquiv = compoundAnnualBpsFromMonthly(d.monthlyRateBps)
                    return (
                      <tr key={d.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {d.name}
                            </span>
                            {emerg && (
                              <span className="rounded-md bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-300">
                                1ª Prioridade
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {DEBT_TYPE_LABELS[d.type]}
                          </p>
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-900 dark:text-white">
                          {formatCurrency(fromCents(d.balanceCents))}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                          {formatBpsPercent(d.monthlyRateBps)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-slate-600 dark:text-slate-300">
                          {d.cetAnnualBps ? (
                            <span className="font-semibold text-rose-600 dark:text-rose-400">
                              CET {formatBpsPercent(d.cetAnnualBps)} a.a.
                            </span>
                          ) : (
                            <span>~{formatBpsPercent(annualEquiv)} a.a.</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-200">
                          {formatCurrency(fromCents(d.minimumPaymentCents))}
                        </td>
                        <td className="px-4 py-2.5 text-center tabular-nums text-slate-500 dark:text-slate-400">
                          Dia {d.dueDay}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditForm(d)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-blue-500 dark:hover:bg-slate-800"
                              title="Editar"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Excluir a dívida "${d.name}"?`)) {
                                  onDeleteDebt(d.id)
                                  setAiAdvice(null)
                                }
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                              title="Excluir"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* 3 Cards comparativos de estratégia */}
          <section className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            {(['bola_de_neve', 'avalanche', 'hibrida'] as DebtStrategyId[]).map((id) => {
              const s = comparison.strategies[id]
              const isSelected = selectedStrategy === id
              const isBestInterest = comparison.bestByInterest === id && !s.stalled
              const isAiPick = aiAdvice?.recommendedStrategy === id

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedStrategy(id)}
                  className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                    isSelected
                      ? 'border-blue-500 bg-blue-50/40 ring-1 ring-blue-500/30 dark:bg-blue-500/10'
                      : 'border-slate-200 bg-white hover:border-blue-400/50 dark:border-slate-800/80 dark:bg-[#0d1424]'
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {s.title}
                      </span>
                      <div className="flex gap-1">
                        {isBestInterest && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            <Award className="h-3 w-3" />
                            Menor juro
                          </span>
                        )}
                        {isAiPick && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:text-violet-300">
                            <Sparkles className="h-3 w-3" />
                            IA
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {s.subtitle}
                    </p>

                    {s.stalled ? (
                      <p className="mt-3 rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-300">
                        Orçamento mensal insuficiente para cobrir os juros. Aumente o valor extra ou
                        renegocie a taxa.
                      </p>
                    ) : (
                      <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-[#090f1d]">
                        <div>
                          <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                            Quitação prevista
                          </span>
                          <strong className="tabular-nums text-slate-900 dark:text-white">
                            {s.payoffMonthKey ? formatMonthLabel(s.payoffMonthKey) : '—'}
                          </strong>
                          <span className="block text-[10px] text-slate-500">
                            ({s.monthsToPayoff} {s.monthsToPayoff === 1 ? 'mês' : 'meses'})
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                            Juros totais
                          </span>
                          <strong className="tabular-nums text-amber-600 dark:text-amber-400">
                            {formatCurrency(fromCents(s.totalInterestCents))}
                          </strong>
                          <span className="block text-[10px] tabular-nums text-slate-500">
                            Parcela {formatCurrency(fromCents(s.suggestedMonthlyPaymentCents))}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Ordem de quitação */}
                    <div className="mt-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Ordem de quitação
                      </p>
                      <ol className="mt-1 space-y-0.5 text-[11px] text-slate-700 dark:text-slate-300">
                        {s.order.map((o, idx) => (
                          <li key={o.debtId} className="flex items-center justify-between gap-2">
                            <span className="truncate">
                              {idx + 1}. {o.name}
                            </span>
                            <span className="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">
                              {o.paidOffMonthIndex ? `Mês ${o.paidOffMonthIndex}` : '—'}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1 border-t border-slate-200/70 pt-2.5 text-[11px] dark:border-slate-800">
                    <p className="text-emerald-700 dark:text-emerald-400">+ {s.pros[0]}</p>
                    <p className="text-slate-500 dark:text-slate-400">− {s.cons[0]}</p>
                  </div>
                </button>
              )
            })}
          </section>

          {/* Tabela mês a mês + Recomendação da IA */}
          <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Tabela mês a mês */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800/80 dark:bg-[#0d1424] xl:col-span-8">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Acompanhamento mês a mês — {activeStrategyResult.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Clique em outro card acima para alternar a tabela entre Bola de Neve, Avalanche
                    e Híbrida.
                  </p>
                </div>
              </div>

              <div className="max-h-96 overflow-auto">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 dark:bg-[#090f1d]">
                    <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="px-4 py-2.5">Mês</th>
                      <th className="px-4 py-2.5">Dívida foco</th>
                      <th className="px-4 py-2.5 text-right">Pagamento</th>
                      <th className="px-4 py-2.5 text-right">Juros</th>
                      <th className="px-4 py-2.5 text-right">Saldo restante</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {activeStrategyResult.schedule.slice(0, 60).map((row) => (
                      <tr
                        key={row.monthIndex}
                        className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                      >
                        <td className="px-4 py-2 font-medium tabular-nums text-slate-900 dark:text-white">
                          {formatMonthLabel(row.monthKey)}
                        </td>
                        <td className="px-4 py-2 text-slate-700 dark:text-slate-300">
                          <span>{row.focusDebtName}</span>
                          {row.paidOffThisMonth.length > 0 && (
                            <span className="ml-1.5 inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              Quitou {row.paidOffThisMonth.join(', ')}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                          {formatCurrency(fromCents(row.totalPaymentCents))}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums text-amber-600 dark:text-amber-400">
                          {formatCurrency(fromCents(row.totalInterestCents))}
                        </td>
                        <td className="px-4 py-2 text-right font-bold tabular-nums text-slate-900 dark:text-white">
                          {formatCurrency(fromCents(row.remainingBalanceCents))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Card Recomendação da IA */}
            <div className="flex flex-col justify-between rounded-2xl border border-violet-300/60 bg-gradient-to-br from-violet-50 to-white p-5 shadow-xs dark:border-violet-500/30 dark:from-violet-500/10 dark:to-[#0d1424] xl:col-span-4">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Sparkles className="h-4 w-4 text-violet-500" />
                  Recomendação da IA
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  A IA lê os números calculados acima e recomenda a melhor estratégia para o seu
                  cenário.
                </p>

                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => void handleAskAi()}
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-violet-500 disabled:opacity-60"
                >
                  {aiBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {aiBusy
                    ? 'Analisando estratégias...'
                    : aiAdvice
                      ? 'Gerar recomendação novamente'
                      : 'Explicar e recomendar com IA'}
                </button>

                {aiError && (
                  <p className="mt-3 text-xs text-rose-600 dark:text-rose-400">{aiError}</p>
                )}

                {aiAdvice && (
                  <div className="mt-4 space-y-3 text-xs">
                    <div className="rounded-xl bg-violet-500/15 px-3 py-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300">
                        Estratégia recomendada
                      </span>
                      <p className="mt-0.5 text-sm font-extrabold text-slate-900 dark:text-white">
                        {comparison.strategies[aiAdvice.recommendedStrategy].title}
                      </p>
                      <p className="mt-0.5 text-slate-700 dark:text-slate-200">
                        {aiAdvice.headline}
                      </p>
                    </div>

                    <p className="leading-relaxed text-slate-700 dark:text-slate-300">
                      {aiAdvice.explanation}
                    </p>

                    {aiAdvice.brazilTips.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Dicas práticas (Brasil)
                        </p>
                        <ul className="space-y-1">
                          {aiAdvice.brazilTips.map((tip, i) => (
                            <li
                              key={i}
                              className="flex items-start gap-2 text-slate-700 dark:text-slate-300"
                            >
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500" />
                              <span>{tip}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>
        </>
      )}

      {/* Aviso obrigatório */}
      <p className="text-center text-[11px] text-slate-400 dark:text-slate-500">
        Estimativa gerada automaticamente, não é consultoria financeira.
      </p>
    </div>
  )
}
