import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Lock,
  Pencil,
  Plus,
  ShieldCheck,
  Target,
  Trash2,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  computeEmergencyFundTarget,
  computeSavingsRecommendation,
  GOAL_KIND_LABELS,
  simulateGoalContributions,
  sortGoalsByPriority,
} from '../logic/goals'
import { fromCents, toCents } from '../logic/hiddenExpenses'
import type { Debt, Goal, GoalKind, Transaction } from '../types/finance'
import { formatCurrency, formatMonthLabel } from '../utils/format'

interface GoalsViewProps {
  monthKey: string
  transactions: Transaction[]
  debts: Debt[]
  goals: Goal[]
  onSaveGoal: (goal: Omit<Goal, 'id' | 'createdAt'>, editingId?: string) => void
  onDeleteGoal: (id: string) => void
  onAdjustGoalSaved: (id: string, deltaCents: number) => void
}

function parseBrNumber(raw: string): number {
  const clean = raw.replace(/\./g, '').replace(',', '.').trim()
  const num = Number(clean)
  return Number.isFinite(num) ? num : NaN
}

export function GoalsView({
  monthKey,
  transactions,
  debts,
  goals,
  onSaveGoal,
  onDeleteGoal,
  onAdjustGoalSaved,
}: GoalsViewProps) {
  const [reserveMonths, setReserveMonths] = useState<3 | 6>(6)
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null)

  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [kind, setKind] = useState<GoalKind>('reserva_emergencia')
  const [targetInput, setTargetInput] = useState('')
  const [savedInput, setSavedInput] = useState('0,00')
  const [deadlineMonth, setDeadlineMonth] = useState('')
  const [isProtected, setIsProtected] = useState(true)
  const [formError, setFormError] = useState('')

  const emergencyEstimate = useMemo(
    () => computeEmergencyFundTarget(transactions, reserveMonths),
    [transactions, reserveMonths],
  )

  const recommendation = useMemo(
    () => computeSavingsRecommendation(transactions, debts, goals),
    [transactions, debts, goals],
  )

  const sortedGoals = useMemo(() => sortGoalsByPriority(goals), [goals])

  const emergencyGoal = useMemo(
    () => goals.find((g) => g.kind === 'reserva_emergencia') ?? null,
    [goals],
  )

  const activeSimGoal = useMemo(() => {
    if (selectedGoalId) {
      const found = sortedGoals.find((g) => g.id === selectedGoalId)
      if (found) return found
    }
    if (emergencyGoal) return emergencyGoal
    if (sortedGoals[0]) return sortedGoals[0]
    return {
      id: 'virtual-reserve',
      name: `Reserva de Emergência (${reserveMonths} meses)`,
      kind: 'reserva_emergencia' as GoalKind,
      targetCents: emergencyEstimate.targetSelectedCents,
      savedCents: 0,
      protected: true,
      createdAt: '',
    }
  }, [selectedGoalId, sortedGoals, emergencyGoal, reserveMonths, emergencyEstimate])

  function resetForm() {
    setEditingId(null)
    setName('')
    setKind('viagem')
    setTargetInput('')
    setSavedInput('0,00')
    setDeadlineMonth('')
    setIsProtected(false)
    setFormError('')
  }

  function openNewForm(presetKind?: GoalKind) {
    resetForm()
    if (presetKind) {
      setKind(presetKind)
      if (presetKind === 'reserva_emergencia') {
        setName(`Reserva de Emergência (${reserveMonths} meses)`)
        setTargetInput(
          fromCents(emergencyEstimate.targetSelectedCents).toFixed(2).replace('.', ','),
        )
        setIsProtected(true)
      }
    }
    setShowForm(true)
  }

  function openEditForm(g: Goal) {
    setEditingId(g.id)
    setName(g.name)
    setKind(g.kind)
    setTargetInput(fromCents(g.targetCents).toFixed(2).replace('.', ','))
    setSavedInput(fromCents(g.savedCents).toFixed(2).replace('.', ','))
    setDeadlineMonth(g.deadlineMonth ?? '')
    setIsProtected(g.protected)
    setFormError('')
    setShowForm(true)
  }

  function handleSyncEmergencyGoal() {
    const targetCents = emergencyEstimate.targetSelectedCents
    if (targetCents <= 0) return
    if (emergencyGoal) {
      onSaveGoal(
        {
          name: `Reserva de Emergência (${reserveMonths} meses)`,
          kind: 'reserva_emergencia',
          targetCents,
          savedCents: emergencyGoal.savedCents,
          deadlineMonth: emergencyGoal.deadlineMonth,
          protected: true,
        },
        emergencyGoal.id,
      )
    } else {
      onSaveGoal({
        name: `Reserva de Emergência (${reserveMonths} meses)`,
        kind: 'reserva_emergencia',
        targetCents,
        savedCents: 0,
        protected: true,
      })
    }
  }

  function handleSubmitForm(e: React.FormEvent) {
    e.preventDefault()
    const cleanName = name.trim()
    const targetVal = parseBrNumber(targetInput)
    const savedVal = parseBrNumber(savedInput || '0')

    if (!cleanName) return setFormError('Informe o nome da meta.')
    if (!Number.isFinite(targetVal) || targetVal <= 0) {
      return setFormError('Informe um valor-alvo maior que zero.')
    }
    if (!Number.isFinite(savedVal) || savedVal < 0) {
      return setFormError('Informe um valor já guardado válido (zero ou positivo).')
    }

    onSaveGoal(
      {
        name: cleanName,
        kind,
        targetCents: toCents(targetVal),
        savedCents: toCents(savedVal),
        deadlineMonth: deadlineMonth && /^\d{4}-\d{2}$/.test(deadlineMonth) ? deadlineMonth : undefined,
        protected: isProtected,
      },
      editingId ?? undefined,
    )
    setShowForm(false)
    resetForm()
  }

  function handleQuickDeposit(g: Goal) {
    const raw = window.prompt(`Quanto deseja aportar em "${g.name}"? (R$)`, '500,00')
    if (!raw) return
    const val = parseBrNumber(raw)
    if (!Number.isFinite(val) || val <= 0) return
    onAdjustGoalSaved(g.id, toCents(val))
  }

  function handleQuickWithdraw(g: Goal) {
    if (g.protected) {
      const ok = window.confirm(
        `ATENÇÃO — META PROTEGIDA (${g.name})\n\nEsta meta tem regra de proteção contra retiradas por impulso. Confirme que se trata realmente de uma emergência prevista antes de sacar.`,
      )
      if (!ok) return
    }
    const raw = window.prompt(`Quanto deseja retirar de "${g.name}"? (R$)`, '200,00')
    if (!raw) return
    const val = parseBrNumber(raw)
    if (!Number.isFinite(val) || val <= 0) return
    onAdjustGoalSaved(g.id, -toCents(val))
  }

  const reserveTargetCents = emergencyGoal?.targetCents ?? emergencyEstimate.targetSelectedCents
  const reserveSavedCents = emergencyGoal?.savedCents ?? 0
  const reservePct =
    reserveTargetCents > 0
      ? Math.min(100, Math.round((reserveSavedCents * 100) / reserveTargetCents))
      : 0

  return (
    <div className="space-y-5">
      {/* Hero Card: Reserva de Emergência */}
      <section className="rounded-2xl border border-teal-300/60 bg-gradient-to-br from-slate-900 via-[#0d1f36] to-teal-950 p-5 text-white shadow-md dark:border-teal-500/30 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500/20 px-2.5 py-1 text-xs font-bold text-teal-200">
                <ShieldCheck className="h-3.5 w-3.5" />
                Reserva de Emergência
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-slate-200">
                <Lock className="h-3 w-3 text-teal-300" />
                Proteção ativa contra retiradas
              </span>
            </div>

            <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              Meta calculada:{' '}
              <span className="tabular-nums text-teal-300">
                {formatCurrency(fromCents(emergencyEstimate.targetSelectedCents))}
              </span>
            </h2>

            <p className="text-xs text-slate-300">
              Baseada nos seus gastos fixos reais médios de{' '}
              <strong className="tabular-nums text-white">
                {formatCurrency(fromCents(emergencyEstimate.avgFixedMonthlyCents))}/mês
              </strong>{' '}
              ({emergencyEstimate.monthsSampled}{' '}
              {emergencyEstimate.monthsSampled === 1 ? 'mês' : 'meses'} no histórico).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-white/10 p-1">
              {([3, 6] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setReserveMonths(m)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold tabular-nums transition ${
                    reserveMonths === m
                      ? 'bg-teal-400 text-slate-950'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  {m} meses ({formatCurrency(fromCents(m === 3 ? emergencyEstimate.target3MonthsCents : emergencyEstimate.target6MonthsCents))})
                </button>
              ))}
            </div>

            {emergencyEstimate.targetSelectedCents > 0 && (
              <button
                type="button"
                onClick={handleSyncEmergencyGoal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-slate-100"
              >
                <Target className="h-3.5 w-3.5 text-teal-600" />
                {emergencyGoal ? 'Atualizar meta da reserva' : 'Criar meta da reserva'}
              </button>
            )}
          </div>
        </div>

        {/* Barra de progresso da reserva */}
        <div className="mt-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs tabular-nums">
            <span className="text-slate-200">
              Guardado:{' '}
              <strong className="text-white">{formatCurrency(fromCents(reserveSavedCents))}</strong>{' '}
              de {formatCurrency(fromCents(reserveTargetCents))}
            </span>
            <span className="font-bold text-teal-300">{reservePct}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-gradient-to-r from-teal-400 to-emerald-400 transition-all"
              style={{ width: `${reservePct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Orientação de prioridade + frequência */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800/80 dark:bg-[#0d1424]">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-bold text-slate-900 dark:text-white">
              Regra de prioridade: 1º Urgências → 2º Reserva de Emergência → 3º Demais metas
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {recommendation.priorityMessage}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Sugestão de poupança:{' '}
              <strong className="text-teal-600 dark:text-teal-400">
                {recommendation.suggestedPctOfIncome}% da renda
              </strong>{' '}
              · Frequência{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {recommendation.suggestedFrequency}
              </strong>{' '}
              — {recommendation.frequencyTip}
            </p>
          </div>

          <button
            type="button"
            onClick={() => openNewForm()}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-600/20 transition hover:bg-blue-500"
          >
            <Plus className="h-4 w-4" />
            Nova meta
          </button>
        </div>
      </section>

      {/* Simulação de aportes: Pequeno, Médio e Alto */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Simulação de aportes para: {activeSimGoal.name}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Clique em qualquer meta abaixo para simular os 3 níveis de aporte para ela.
            </p>
          </div>
          {recommendation.avgIncomeMonthlyCents > 0 && (
            <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
              Renda média detectada:{' '}
              <strong className="text-slate-900 dark:text-white">
                {formatCurrency(fromCents(recommendation.avgIncomeMonthlyCents))}/mês
              </strong>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {recommendation.tiers.map((tier) => {
            const sim = simulateGoalContributions(activeSimGoal, tier.monthlyCents, monthKey)
            const isSuggested = tier.id === 'medio'
            return (
              <div
                key={tier.id}
                className={`rounded-2xl border p-4 shadow-xs ${
                  isSuggested
                    ? 'border-teal-500/60 bg-teal-50/40 dark:border-teal-500/40 dark:bg-teal-500/10'
                    : 'border-slate-200 bg-white dark:border-slate-800/80 dark:bg-[#0d1424]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {tier.label}
                  </span>
                  <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-bold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {tier.pctOfIncome}% renda
                  </span>
                </div>
                <p className="mt-2 text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                  {formatCurrency(fromCents(tier.monthlyCents))}
                  <span className="text-xs font-medium text-slate-400">/mês</span>
                </p>
                <p className="mt-1.5 text-xs tabular-nums text-slate-600 dark:text-slate-300">
                  {sim.monthsToReach === 0 ? (
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      Meta já atingida!
                    </span>
                  ) : sim.monthsToReach !== null && sim.estimatedMonthKey ? (
                    <>
                      Atinge em{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {sim.monthsToReach} {sim.monthsToReach === 1 ? 'mês' : 'meses'}
                      </strong>{' '}
                      ({formatMonthLabel(sim.estimatedMonthKey)})
                    </>
                  ) : (
                    'Defina um valor-alvo para simular'
                  )}
                </p>
                {sim.meetsDeadline !== null && (
                  <p
                    className={`mt-1 text-[11px] font-semibold ${
                      sim.meetsDeadline
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {sim.meetsDeadline ? 'Dentro do prazo escolhido' : 'Passa do prazo escolhido'}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* Formulário de nova meta / edição */}
      {showForm && (
        <form
          onSubmit={handleSubmitForm}
          className="rounded-2xl border border-blue-300/70 bg-white p-5 shadow-xs dark:border-blue-500/30 dark:bg-[#0d1424]"
        >
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {editingId ? 'Editar meta' : 'Nova meta financeira'}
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
                Nome da meta
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Viagem em família, Trocar de carro"
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Tipo
              </label>
              <select
                value={kind}
                onChange={(e) => {
                  const next = e.target.value as GoalKind
                  setKind(next)
                  if (next === 'reserva_emergencia') setIsProtected(true)
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
              >
                {(Object.keys(GOAL_KIND_LABELS) as GoalKind[]).map((k) => (
                  <option key={k} value={k}>
                    {GOAL_KIND_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Prazo (mês · opcional)
              </label>
              <input
                type="month"
                value={deadlineMonth}
                onChange={(e) => setDeadlineMonth(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Valor-alvo (R$)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
                placeholder="10000,00"
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold tabular-nums text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Valor já guardado (R$)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={savedInput}
                onChange={(e) => setSavedInput(e.target.value)}
                placeholder="0,00"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold tabular-nums text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-[#090f1d] dark:text-slate-300 sm:col-span-2">
              <input
                type="checkbox"
                checked={isProtected}
                onChange={(e) => setIsProtected(e.target.checked)}
                className="rounded text-teal-600 focus:ring-teal-500"
              />
              <span>
                <strong>Meta protegida:</strong> exibir alerta ao lançar retirada ligada a esta meta
              </span>
            </label>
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
              {editingId ? 'Salvar meta' : 'Criar meta'}
            </button>
          </div>
        </form>
      )}

      {/* Grid de metas ordenadas por prioridade */}
      {sortedGoals.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center shadow-xs dark:border-slate-800/80 dark:bg-[#0d1424]">
          <Target className="mb-3 h-8 w-8 text-slate-300 dark:text-slate-700" />
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Nenhuma meta cadastrada ainda
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Comece criando sua Reserva de Emergência no botão acima ou cadastre uma nova meta.
          </p>
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {sortedGoals.map((g, idx) => {
            const sim = simulateGoalContributions(
              g,
              recommendation.tiers[1].monthlyCents,
              monthKey,
            )
            const isSelected = activeSimGoal.id === g.id
            return (
              <div
                key={g.id}
                onClick={() => setSelectedGoalId(g.id)}
                className={`cursor-pointer rounded-2xl border p-4 shadow-xs transition ${
                  isSelected
                    ? 'border-blue-500 bg-blue-50/30 ring-1 ring-blue-500/25 dark:bg-blue-500/10'
                    : 'border-slate-200 bg-white hover:border-blue-400/50 dark:border-slate-800/80 dark:bg-[#0d1424]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        Prioridade {idx + 1}
                      </span>
                      <span className="rounded-md bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-blue-600 dark:text-blue-300">
                        {GOAL_KIND_LABELS[g.kind]}
                      </span>
                      {g.protected && (
                        <span
                          title="Meta protegida contra retiradas"
                          className="inline-flex items-center gap-0.5 rounded-md bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700 dark:text-teal-300"
                        >
                          <Lock className="h-2.5 w-2.5" />
                          Protegida
                        </span>
                      )}
                    </div>
                    <h4 className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
                      {g.name}
                    </h4>
                  </div>

                  <div
                    className="flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => openEditForm(g)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-500 dark:hover:bg-slate-800"
                      title="Editar meta"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Excluir a meta "${g.name}"?`)) {
                          onDeleteGoal(g.id)
                        }
                      }}
                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                      title="Excluir meta"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-slate-600 dark:text-slate-300">
                      <strong className="text-slate-900 dark:text-white">
                        {formatCurrency(fromCents(g.savedCents))}
                      </strong>{' '}
                      / {formatCurrency(fromCents(g.targetCents))}
                    </span>
                    <span className="font-bold text-teal-600 dark:text-teal-400">
                      {sim.progressPct}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-500 to-teal-400 transition-all"
                      style={{ width: `${sim.progressPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    <span>Faltam {formatCurrency(fromCents(sim.remainingCents))}</span>
                    {g.deadlineMonth && <span>Prazo: {formatMonthLabel(g.deadlineMonth)}</span>}
                  </div>
                </div>

                <div
                  className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => handleQuickDeposit(g)}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-500/15 px-2.5 py-1.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-500/25 dark:text-emerald-300"
                  >
                    <ArrowUpCircle className="h-3.5 w-3.5" />
                    Aportar
                  </button>
                  <button
                    type="button"
                    disabled={g.savedCents <= 0}
                    onClick={() => handleQuickWithdraw(g)}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/20 disabled:opacity-40 dark:text-rose-300"
                  >
                    <ArrowDownCircle className="h-3.5 w-3.5" />
                    Retirar
                  </button>
                </div>
              </div>
            )
          })}
        </section>
      )}

      {/* Regras de proteção da reserva */}
      <section className="rounded-2xl border border-amber-300/50 bg-amber-50/50 p-4 text-xs text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200">
        <p className="flex items-center gap-1.5 font-bold">
          <AlertTriangle className="h-4 w-4 text-amber-500" />
          Regras para não gastar a Reserva de Emergência
        </p>
        <ul className="mt-1.5 list-disc space-y-1 pl-5 opacity-90">
          <li>Deixe a reserva separada da conta corrente do dia a dia (liquidez diária, ex.: Tesouro Selic ou CDB 100% CDI).</li>
          <li>Use apenas para emergências reais (saúde, perda de renda, conserto urgente) — nunca para compras parceladas ou viagens.</li>
          <li>Ao lançar qualquer despesa vinculada a uma meta protegida no Painel, o sistema dispara um alerta de confirmação antes de salvar.</li>
        </ul>
      </section>

      {/* Aviso obrigatório */}
      <p className="text-center text-[11px] text-slate-400 dark:text-slate-500">
        Estimativa gerada automaticamente, não é consultoria financeira.
      </p>
    </div>
  )
}
