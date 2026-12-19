import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Landmark,
  Lock,
  Pencil,
  PiggyBank,
  Plus,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  computeEmergencyFundTarget,
  computeSavingsRecommendation,
  GOAL_KIND_LABELS,
  simulateGoalWithYield,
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

// Rendimento líquido ilustrativo de renda fixa conservadora no Brasil (~0,85%/mês ≈ CDB 100% CDI / Tesouro Selic)
const SAFE_FIXED_INCOME_BPS = 85
const QUICK_PRESETS_CENTS = [30_000, 50_000, 80_000, 100_000, 150_000]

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
  const [monthlyDepositCents, setMonthlyDepositCents] = useState<number>(80_000) // R$ 800,00 padrão
  const [useSafeYield, setUseSafeYield] = useState<boolean>(true)
  const [showGuide, setShowGuide] = useState<boolean>(true)

  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [kind, setKind] = useState<GoalKind>('viagem')
  const [targetInput, setTargetInput] = useState('')
  const [savedInput, setSavedInput] = useState('0,00')
  const [deadlineMonth, setDeadlineMonth] = useState('')
  const [isProtected, setIsProtected] = useState(false)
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
    // Prioriza a primeira meta pessoal cadastrada (ex: Formatura, Viagem) para o simulador
    const personal = sortedGoals.find((g) => g.kind !== 'reserva_emergencia')
    if (personal) return personal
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
  }, [selectedGoalId, sortedGoals, reserveMonths, emergencyEstimate])

  const activeRateBps = useSafeYield ? SAFE_FIXED_INCOME_BPS : 0

  const yieldSim = useMemo(
    () => simulateGoalWithYield(activeSimGoal, monthlyDepositCents, activeRateBps, monthKey),
    [activeSimGoal, monthlyDepositCents, activeRateBps, monthKey],
  )

  // Ajusta o valor sugerido do slider ao trocar de meta (para o valor exato do prazo, se existir)
  useEffect(() => {
    const baseSim = simulateGoalWithYield(activeSimGoal, 80_000, SAFE_FIXED_INCOME_BPS, monthKey)
    if (baseSim.requiredMonthlyWithYieldCents && baseSim.requiredMonthlyWithYieldCents > 0) {
      const rounded = Math.ceil(baseSim.requiredMonthlyWithYieldCents / 5000) * 5000
      setMonthlyDepositCents(Math.max(10_000, Math.min(500_000, rounded)))
    } else if (recommendation.tiers[1]?.monthlyCents) {
      setMonthlyDepositCents(recommendation.tiers[1].monthlyCents)
    }
  }, [activeSimGoal.id]) // eslint-disable-line react-hooks/exhaustive-deps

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

    if (!cleanName) return setFormError('Dê um nome fácil de lembrar para o objetivo.')
    if (!Number.isFinite(targetVal) || targetVal <= 0) {
      return setFormError('Informe de quanto você precisa (valor maior que zero).')
    }
    if (!Number.isFinite(savedVal) || savedVal < 0) {
      return setFormError('Informe quanto já tem guardado (pode ser 0,00).')
    }

    onSaveGoal(
      {
        name: cleanName,
        kind,
        targetCents: toCents(targetVal),
        savedCents: toCents(savedVal),
        deadlineMonth:
          deadlineMonth && /^\d{4}-\d{2}$/.test(deadlineMonth) ? deadlineMonth : undefined,
        protected: isProtected,
      },
      editingId ?? undefined,
    )
    setShowForm(false)
    resetForm()
  }

  function handleQuickDeposit(g: Goal) {
    const suggested =
      monthlyDepositCents > 0
        ? fromCents(monthlyDepositCents).toFixed(2).replace('.', ',')
        : '500,00'
    const raw = window.prompt(
      `Quanto você guardou agora para "${g.name}"? (R$)\n\nDica: registre aqui toda vez que transferir para a caixinha/investimento.`,
      suggested,
    )
    if (!raw) return
    const val = parseBrNumber(raw)
    if (!Number.isFinite(val) || val <= 0) return
    onAdjustGoalSaved(g.id, toCents(val))
  }

  function handleQuickWithdraw(g: Goal) {
    if (g.protected) {
      const ok = window.confirm(
        `ATENÇÃO — OBJETIVO PROTEGIDO (${g.name})\n\nVocê ativou a trava de segurança neste objetivo para evitar saques por impulso. Confirma que realmente precisa retirar esse valor agora?`,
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

  const totalForBar = yieldSim.totalDepositedCents + yieldSim.totalInterestEarnedCents
  const interestSharePct =
    totalForBar > 0 ? Math.round((yieldSim.totalInterestEarnedCents * 100) / totalForBar) : 0
  const sliderMaxCents = Math.max(300_000, Math.min(1_000_000, Math.ceil((activeSimGoal.targetCents / 10) / 10_000) * 10_000))

  return (
    <div className="space-y-6">
      {/* 1. Meus Sonhos e Objetivos (no topo, fácil de ver e interagir) */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
              <Target className="h-5 w-5 text-teal-500" />
              Meus Sonhos & Objetivos ({sortedGoals.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Clique em qualquer objetivo para simular quanto guardar por mês e quando você chega lá.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openNewForm()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-cyan-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-teal-600/25 transition hover:from-teal-400 hover:to-cyan-500"
          >
            <Plus className="h-4 w-4" />
            Criar novo objetivo
          </button>
        </div>

        {/* Formulário de criação / edição (linguagem simples) */}
        {showForm && (
          <form
            onSubmit={handleSubmitForm}
            className="rounded-2xl border border-teal-300/70 bg-white p-5 shadow-xs dark:border-teal-500/35 dark:bg-[#0d1424]"
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {editingId ? 'Editar objetivo' : 'Qual é o seu próximo objetivo?'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Ex: Formatura da filha, viagem em família, reserva para imprevistos ou trocar de carro.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false)
                  resetForm()
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Nome do objetivo
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Formatura de Medicina, Viagem dos sonhos"
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Categoria
                </label>
                <select
                  value={kind}
                  onChange={(e) => {
                    const next = e.target.value as GoalKind
                    setKind(next)
                    if (next === 'reserva_emergencia') setIsProtected(true)
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
                >
                  {(Object.keys(GOAL_KIND_LABELS) as GoalKind[]).map((k) => (
                    <option key={k} value={k}>
                      {GOAL_KIND_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Quando quer atingir? (opcional)
                </label>
                <input
                  type="month"
                  value={deadlineMonth}
                  onChange={(e) => setDeadlineMonth(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  De quanto precisa? (R$)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  placeholder="Ex: 30000,00"
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Quanto já tem guardado? (R$)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={savedInput}
                  onChange={(e) => setSavedInput(e.target.value)}
                  placeholder="0,00"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
                />
              </div>

              <div className="flex items-end sm:col-span-2">
                <label className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-[#070c18] dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={isProtected}
                    onChange={(e) => setIsProtected(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-600"
                  />
                  <span>
                    <strong>Ativar trava de segurança:</strong> me avise antes de mexer nesse dinheiro
                  </span>
                </label>
              </div>
            </div>

            {formError && (
              <p className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-500">
                {formError}
              </p>
            )}

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false)
                  resetForm()
                }}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-xl bg-teal-600 px-5 py-2 text-xs font-bold text-white hover:bg-teal-500"
              >
                {editingId ? 'Salvar alterações' : 'Salvar objetivo'}
              </button>
            </div>
          </form>
        )}

        {sortedGoals.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-8 text-center dark:border-slate-700 dark:bg-[#0d1424]/70">
            <PiggyBank className="mx-auto h-10 w-10 text-teal-500/80" />
            <p className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
              Comece criando seu primeiro objetivo!
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
              Pode ser a formatura da sua filha, uma viagem especial ou sua reserva de segurança.
              Nós calculamos automaticamente quanto guardar por mês.
            </p>
            <button
              type="button"
              onClick={() => openNewForm('viagem')}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-500"
            >
              <Plus className="h-4 w-4" />
              Criar meu primeiro objetivo
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {sortedGoals.map((g) => {
              const pct =
                g.targetCents > 0
                  ? Math.min(100, Math.round((g.savedCents * 100) / g.targetCents))
                  : 0
              const remainingCents = Math.max(0, g.targetCents - g.savedCents)
              const isSelected = activeSimGoal.id === g.id
              const goalCalc = simulateGoalWithYield(g, 50_000, SAFE_FIXED_INCOME_BPS, monthKey)

              return (
                <div
                  key={g.id}
                  onClick={() => setSelectedGoalId(g.id)}
                  className={`cursor-pointer rounded-2xl border p-5 transition ${
                    isSelected
                      ? 'border-teal-400 bg-white ring-2 ring-teal-400/30 dark:border-teal-400/70 dark:bg-[#0d1424]'
                      : 'border-slate-200 bg-white hover:border-teal-400/40 dark:border-slate-800/80 dark:bg-[#0d1424]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-teal-500/15 px-2.5 py-0.5 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                          {GOAL_KIND_LABELS[g.kind]}
                        </span>
                        {g.deadlineMonth && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                            <CalendarClock className="h-3 w-3 text-teal-400" />
                            {formatMonthLabel(g.deadlineMonth)}
                            {goalCalc.monthsUntilDeadline !== null &&
                            goalCalc.monthsUntilDeadline > 0
                              ? ` (${goalCalc.monthsUntilDeadline} meses)`
                              : ''}
                          </span>
                        )}
                        {g.protected && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                            <Lock className="h-2.5 w-2.5" />
                            Protegido
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 truncate text-base font-extrabold text-slate-900 dark:text-white">
                        {g.name}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          openEditForm(g)
                        }}
                        title="Editar objetivo"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          if (window.confirm(`Remover o objetivo "${g.name}"?`)) {
                            onDeleteGoal(g.id)
                          }
                        }}
                        title="Remover objetivo"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Progresso */}
                  <div className="mt-3.5 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 tabular-nums">
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        <strong className="text-lg font-extrabold text-slate-900 dark:text-white">
                          {formatCurrency(fromCents(g.savedCents))}
                        </strong>{' '}
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          de {formatCurrency(fromCents(g.targetCents))}
                        </span>
                      </p>
                      <span className="text-sm font-extrabold text-teal-600 dark:text-teal-300">
                        {pct}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-teal-400 to-cyan-400 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {/* Orientação prática em 1 linha */}
                  <div className="mt-3 rounded-xl bg-slate-50/90 px-3 py-2 text-xs text-slate-600 dark:bg-white/5 dark:text-slate-300">
                    {remainingCents === 0 ? (
                      <span className="flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-4 w-4" />
                        Parabéns! Você já atingiu este objetivo!
                      </span>
                    ) : goalCalc.requiredMonthlyWithYieldCents &&
                      goalCalc.requiredMonthlyNoYieldCents ? (
                      <span>
                        Para chegar no prazo: guarde{' '}
                        <strong className="tabular-nums text-teal-700 dark:text-teal-300">
                          {formatCurrency(fromCents(goalCalc.requiredMonthlyWithYieldCents))}/mês
                        </strong>{' '}
                        rendendo{' '}
                        <span className="text-[11px] opacity-80">
                          (ou {formatCurrency(fromCents(goalCalc.requiredMonthlyNoYieldCents))}/mês
                          sem rendimento)
                        </span>
                      </span>
                    ) : (
                      <span>
                        Faltam{' '}
                        <strong className="tabular-nums text-slate-900 dark:text-white">
                          {formatCurrency(fromCents(remainingCents))}
                        </strong>{' '}
                        · clique para simular quanto guardar por mês
                      </span>
                    )}
                  </div>

                  {/* Botões humanos */}
                  <div className="mt-3.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleQuickDeposit(g)
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-700 transition hover:bg-emerald-500/25 dark:text-emerald-300"
                    >
                      <ArrowUpCircle className="h-4 w-4" />
                      Guardar dinheiro
                    </button>
                    <button
                      type="button"
                      disabled={g.savedCents <= 0}
                      onClick={(e) => {
                        e.stopPropagation()
                        handleQuickWithdraw(g)
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <ArrowDownCircle className="h-3.5 w-3.5" />
                      Retirar
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* 2. Simulador Interativo: "Quanto cabe no seu bolso por mês?" */}
      <section className="rounded-2xl border border-teal-300/60 bg-white p-5 shadow-xs dark:border-teal-500/30 dark:bg-[#0d1424] sm:p-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500/15 px-2.5 py-1 text-xs font-bold text-teal-700 dark:text-teal-300">
                <Sparkles className="h-3.5 w-3.5" />
                Simulador simples
              </span>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Simulando: <strong className="text-slate-900 dark:text-white">{activeSimGoal.name}</strong>
              </span>
            </div>
            <h3 className="mt-2 text-lg font-extrabold text-slate-900 dark:text-white">
              Quanto cabe no seu bolso guardar por mês?
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Arraste a barra ou escolha um valor abaixo para ver quando você alcança{' '}
              <strong className="tabular-nums text-slate-700 dark:text-slate-200">
                {formatCurrency(fromCents(activeSimGoal.targetCents))}
              </strong>
              .
            </p>
          </div>

          {/* Alternador simples: Com rendimento seguro vs Só guardando */}
          <div className="inline-flex shrink-0 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-[#070c18]">
            <button
              type="button"
              onClick={() => setUseSafeYield(true)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                useSafeYield
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Rendendo (~0,85%/mês)
            </button>
            <button
              type="button"
              onClick={() => setUseSafeYield(false)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                !useSafeYield
                  ? 'bg-slate-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Só guardando (0%)
            </button>
          </div>
        </div>

        {/* Controle do valor mensal */}
        <div className="mt-5 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-white/10 dark:bg-white/5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Se eu guardar todo mês:
              </p>
              <p className="mt-0.5 text-3xl font-extrabold tabular-nums text-teal-600 dark:text-teal-300">
                {formatCurrency(fromCents(monthlyDepositCents))}
                <span className="text-sm font-semibold text-slate-400">/mês</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_PRESETS_CENTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setMonthlyDepositCents(preset)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-bold tabular-nums transition ${
                    monthlyDepositCents === preset
                      ? 'bg-teal-600 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:border-teal-400 dark:border-slate-700 dark:bg-[#0d1424] dark:text-slate-200'
                  }`}
                >
                  {formatCurrency(fromCents(preset)).replace(',00', '')}
                </button>
              ))}
              {yieldSim.requiredMonthlyWithYieldCents &&
                yieldSim.requiredMonthlyWithYieldCents > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setMonthlyDepositCents(
                        useSafeYield
                          ? yieldSim.requiredMonthlyWithYieldCents!
                          : (yieldSim.requiredMonthlyNoYieldCents ?? monthlyDepositCents),
                      )
                    }
                    className="rounded-lg bg-sky-500/15 px-2.5 py-1.5 text-xs font-bold text-sky-700 ring-1 ring-sky-500/30 hover:bg-sky-500/25 dark:text-sky-300"
                  >
                    Valor exato p/ prazo
                  </button>
                )}
            </div>
          </div>

          <input
            type="range"
            min={10_000}
            max={sliderMaxCents}
            step={5_000}
            value={Math.min(sliderMaxCents, monthlyDepositCents)}
            onChange={(e) => setMonthlyDepositCents(Number(e.target.value))}
            className="mt-4 h-2 w-full cursor-pointer accent-teal-500"
          />
          <div className="mt-1 flex justify-between text-[10px] tabular-nums text-slate-400">
            <span>R$ 100/mês</span>
            <span>{formatCurrency(fromCents(sliderMaxCents))}/mês</span>
          </div>
        </div>

        {/* 3 Cards grandes de resultado */}
        <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {/* Resultado 1: Quando chega lá */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Quando você chega lá
            </p>
            <p className="mt-2 text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
              {yieldSim.monthsWithYield === 0
                ? 'Já atingido!'
                : yieldSim.monthsWithYield !== null
                  ? `${yieldSim.monthsWithYield} ${yieldSim.monthsWithYield === 1 ? 'mês' : 'meses'}`
                  : '—'}
            </p>
            <p className="mt-0.5 text-xs font-semibold text-teal-600 dark:text-teal-300">
              {yieldSim.estimatedMonthWithYield
                ? `Previsão: ${formatMonthLabel(yieldSim.estimatedMonthWithYield)}`
                : 'Escolha um valor acima'}
            </p>
            {yieldSim.meetsDeadlineWithYield !== null && activeSimGoal.deadlineMonth && (
              <p
                className={`mt-2 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold ${
                  yieldSim.meetsDeadlineWithYield
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                }`}
              >
                {yieldSim.meetsDeadlineWithYield
                  ? `Chega antes de ${formatMonthLabel(activeSimGoal.deadlineMonth)}!`
                  : `Passa de ${formatMonthLabel(activeSimGoal.deadlineMonth)}`}
              </p>
            )}
          </div>

          {/* Resultado 2: Do seu bolso vs Dinheiro extra dos juros */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              O dinheiro trabalhando por você
            </p>
            <div className="mt-2 space-y-1 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Sai do seu bolso:</span>
                <strong className="text-slate-900 dark:text-white">
                  {formatCurrency(fromCents(yieldSim.totalDepositedCents))}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-emerald-600 dark:text-emerald-400">
                  Dinheiro extra (juros):
                </span>
                <strong className="text-emerald-600 dark:text-emerald-400">
                  +{formatCurrency(fromCents(yieldSim.totalInterestEarnedCents))}
                </strong>
              </div>
            </div>
            <div className="mt-2.5 flex h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
              <div
                className="bg-sky-500 transition-all"
                style={{ width: `${Math.max(0, 100 - interestSharePct)}%` }}
              />
              <div
                className="bg-emerald-400 transition-all"
                style={{ width: `${interestSharePct}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              {useSafeYield && yieldSim.totalInterestEarnedCents > 0
                ? `${interestSharePct}% do valor final vem só dos juros!`
                : 'Ative "Rendendo" acima para ver os juros trabalhando por você.'}
            </p>
          </div>

          {/* Resultado 3: Na data do objetivo (ou economia de tempo) */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {activeSimGoal.deadlineMonth
                ? `Em ${formatMonthLabel(activeSimGoal.deadlineMonth)}`
                : 'Ganho de tempo com rendimento'}
            </p>
            {yieldSim.projectedAtDeadlineCents !== null ? (
              <>
                <p className="mt-2 text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                  {formatCurrency(fromCents(yieldSim.projectedAtDeadlineCents))}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Total acumulado se mantiver{' '}
                  <strong className="tabular-nums text-slate-700 dark:text-slate-200">
                    {formatCurrency(fromCents(monthlyDepositCents))}/mês
                  </strong>{' '}
                  até lá
                  {yieldSim.projectedInterestAtDeadlineCents
                    ? ` (+${formatCurrency(fromCents(yieldSim.projectedInterestAtDeadlineCents))} de juros)`
                    : ''}
                  .
                </p>
              </>
            ) : (
              <>
                <p className="mt-2 text-xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {yieldSim.monthsWithoutYield !== null && yieldSim.monthsWithYield !== null
                    ? `${Math.max(0, yieldSim.monthsWithoutYield - yieldSim.monthsWithYield)} meses antes`
                    : '—'}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Economia de tempo em relação a deixar o dinheiro parado na conta.
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      {/* 3. Guia Prático para Iniciantes: Onde guardar com segurança? */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-[#0d1424]">
        <button
          type="button"
          onClick={() => setShowGuide((v) => !v)}
          className="flex w-full items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-300">
              <BookOpen className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Guia simples: onde guardar esse dinheiro com segurança?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Explicação sem termos difíceis para quem quer investir com tranquilidade (sem risco de bolsa).
              </p>
            </div>
          </div>
          {showGuide ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
          )}
        </button>

        {showGuide && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  <PiggyBank className="h-4 w-4" />
                  1. Caixinha / CDB 100% do CDI
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  É o jeito mais fácil de começar hoje, direto no app do seu banco (BB, Nubank,
                  Itaú, Inter). Rende todo dia útil, você pode sacar quando precisar e tem proteção
                  do <strong>FGC</strong> (até R$ 250 mil).
                </p>
                <p className="mt-2 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                  Indicado para: Reserva de Emergência e começar já!
                </p>
              </div>

              <div className="rounded-xl border border-sky-500/25 bg-sky-500/8 p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-sky-700 dark:text-sky-300">
                  <Landmark className="h-4 w-4" />
                  2. Tesouro Selic (Governo)
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Considerado o investimento mais seguro do Brasil (garantido pelo Tesouro
                  Nacional). Você pode colocar um valor todo mês (a partir de ~R$ 150) e acompanhar
                  crescendo com segurança até a formatura ou viagem.
                </p>
                <p className="mt-2 text-[11px] font-bold text-sky-700 dark:text-sky-300">
                  Indicado para: Metas de 1 a 4 anos (como a formatura!).
                </p>
              </div>

              <div className="rounded-xl border border-violet-500/25 bg-violet-500/8 p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-violet-700 dark:text-violet-300">
                  <TrendingUp className="h-4 w-4" />
                  3. LCI / LCA (Sem Imposto de Renda)
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Funciona parecido com o CDB e também tem proteção do FGC, mas{' '}
                  <strong>não desconta Imposto de Renda</strong> no resgate. Só exige deixar o
                  dinheiro aplicado por um prazo mínimo (geralmente 9 a 12 meses).
                </p>
                <p className="mt-2 text-[11px] font-bold text-violet-700 dark:text-violet-300">
                  Indicado para: Dinheiro que só vai usar em 2029/2030.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
              <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <div className="space-y-1">
                <p className="font-bold">3 passos simples para dar certo todo mês:</p>
                <p className="leading-relaxed">
                  <strong>1)</strong> Assim que cair o salário, transfira primeiro o valor da meta
                  (antes de gastar o resto). <strong>2)</strong> Deixe em uma conta/caixinha
                  separada para não misturar com o dia a dia. <strong>3)</strong> Evite a Poupança
                  tradicional: CDB 100% CDI e Tesouro Selic têm a mesma segurança e rendem bem mais.
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 4. Colchão de Segurança (Reserva de Emergência) */}
      <section className="rounded-2xl border border-teal-300/60 bg-gradient-to-br from-slate-900 via-[#0d1f36] to-teal-950 p-5 text-white shadow-md dark:border-teal-500/30 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500/20 px-2.5 py-1 text-xs font-bold text-teal-200">
                <ShieldCheck className="h-3.5 w-3.5" />
                Colchão de Segurança (Reserva de Emergência)
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-slate-200">
                <Lock className="h-3 w-3 text-teal-300" />
                Protegido contra saques por impulso
              </span>
            </div>

            <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              Valor recomendado:{' '}
              <span className="tabular-nums text-teal-300">
                {formatCurrency(fromCents(emergencyEstimate.targetSelectedCents))}
              </span>
            </h2>

            <p className="max-w-2xl text-xs leading-relaxed text-slate-300">
              É o dinheiro guardado para imprevistos (saúde, carro, mês apertado) para você{' '}
              <strong className="text-white">nunca precisar mexer no dinheiro da formatura</strong>
              . Calculado com base nas suas contas fixas médias de{' '}
              <strong className="tabular-nums text-white">
                {formatCurrency(fromCents(emergencyEstimate.avgFixedMonthlyCents))}/mês
              </strong>
              .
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
                  {m} meses (
                  {formatCurrency(
                    fromCents(
                      m === 3
                        ? emergencyEstimate.target3MonthsCents
                        : emergencyEstimate.target6MonthsCents,
                    ),
                  )}
                  )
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
                {emergencyGoal ? 'Atualizar reserva' : 'Criar meta da reserva'}
              </button>
            )}
          </div>
        </div>

        <div className="mt-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs tabular-nums">
            <span className="text-slate-200">
              Guardado:{' '}
              <strong className="text-white">
                {formatCurrency(fromCents(reserveSavedCents))}
              </strong>{' '}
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

      {/* Aviso de transparência */}
      <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-400">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
        Estimativa gerada automaticamente (rendimento ilustrativo de 0,85%/mês líquido), não é
        consultoria financeira.
      </p>
    </div>
  )
}
