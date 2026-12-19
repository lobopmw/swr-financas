// Lógica determinística de Metas e Reserva de Emergência (100% em centavos inteiros).
import type { Debt, Goal, GoalKind, Transaction } from '../types/finance'
import { isEmergencyDebtType } from './debtPayoff.ts'
import { toCents } from './hiddenExpenses.ts'

export const GOAL_KIND_LABELS: Record<GoalKind, string> = {
  reserva_emergencia: 'Reserva de emergência',
  quitar_dividas: 'Quitar dívidas',
  viagem: 'Viagem',
  investir: 'Investir',
  imovel: 'Comprar imóvel',
  outros: 'Outra meta',
}

export interface EmergencyFundEstimate {
  avgFixedMonthlyCents: number
  monthsSampled: number
  target3MonthsCents: number
  target6MonthsCents: number
  targetSelectedCents: number
  usedFallbackNonFixed: boolean
}

export interface ContributionTier {
  id: 'pequeno' | 'medio' | 'alto'
  label: string
  pctOfIncome: number
  monthlyCents: number
}

export interface GoalSimulation {
  remainingCents: number
  progressPct: number
  monthsToReach: number | null
  estimatedMonthKey: string | null
  meetsDeadline: boolean | null
}

export interface SavingsRecommendation {
  avgIncomeMonthlyCents: number
  suggestedPctOfIncome: number
  suggestedFrequency: 'mensal' | 'quinzenal'
  frequencyTip: string
  hasUrgentDebts: boolean
  priorityMessage: string
  tiers: ContributionTier[]
}

function getTxMonth(t: Transaction): string {
  if (t.budgetMonth && /^\d{4}-\d{2}$/.test(t.budgetMonth)) return t.budgetMonth
  return t.date.slice(0, 7)
}

function shiftMonth(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + delta, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

/**
 * Calcula a Reserva de Emergência como 3 a 6 meses dos gastos fixos reais do histórico.
 * Se ainda não houver despesas marcadas como fixas, usa despesas não-cartão como fallback.
 */
export function computeEmergencyFundTarget(
  transactions: Transaction[],
  targetMonths: 3 | 4 | 5 | 6 = 6,
): EmergencyFundEstimate {
  const fixedExpenses = transactions.filter(
    (t) => t.type === 'expense' && !t.isCreditCard && t.isFixed,
  )
  const usedFallbackNonFixed = fixedExpenses.length === 0
  const source = usedFallbackNonFixed
    ? transactions.filter((t) => t.type === 'expense' && !t.isCreditCard)
    : fixedExpenses

  const byMonth = new Map<string, number>()
  for (const t of source) {
    const cents = toCents(t.amount)
    if (cents <= 0) continue
    const mk = getTxMonth(t)
    byMonth.set(mk, (byMonth.get(mk) ?? 0) + cents)
  }

  const monthValues = [...byMonth.values()]
  const monthsSampled = monthValues.length
  const avgFixedMonthlyCents =
    monthsSampled > 0
      ? Math.round(monthValues.reduce((s, c) => s + c, 0) / monthsSampled)
      : 0

  return {
    avgFixedMonthlyCents,
    monthsSampled,
    target3MonthsCents: avgFixedMonthlyCents * 3,
    target6MonthsCents: avgFixedMonthlyCents * 6,
    targetSelectedCents: avgFixedMonthlyCents * targetMonths,
    usedFallbackNonFixed,
  }
}

/**
 * Simula em quantos meses uma meta é atingida dado um aporte mensal em centavos inteiros.
 */
export function simulateGoalContributions(
  goal: Pick<Goal, 'targetCents' | 'savedCents' | 'deadlineMonth'>,
  monthlyContributionCents: number,
  startMonthKey: string,
): GoalSimulation {
  const target = Math.max(0, goal.targetCents)
  const saved = Math.max(0, goal.savedCents)
  const remainingCents = Math.max(0, target - saved)
  const progressPct =
    target > 0 ? Math.min(100, Math.round((saved * 100) / target)) : 0

  if (remainingCents === 0) {
    return {
      remainingCents: 0,
      progressPct: 100,
      monthsToReach: 0,
      estimatedMonthKey: startMonthKey,
      meetsDeadline: goal.deadlineMonth ? startMonthKey <= goal.deadlineMonth : null,
    }
  }

  if (monthlyContributionCents <= 0) {
    return {
      remainingCents,
      progressPct,
      monthsToReach: null,
      estimatedMonthKey: null,
      meetsDeadline: goal.deadlineMonth ? false : null,
    }
  }

  const monthsToReach = Math.ceil(remainingCents / monthlyContributionCents)
  const estimatedMonthKey = shiftMonth(startMonthKey, monthsToReach)
  const meetsDeadline = goal.deadlineMonth ? estimatedMonthKey <= goal.deadlineMonth : null

  return {
    remainingCents,
    progressPct,
    monthsToReach,
    estimatedMonthKey,
    meetsDeadline,
  }
}

/**
 * Ordena metas seguindo a regra:
 * 1) Urgências (quitar dívidas)
 * 2) Reserva de emergência
 * 3) Demais metas (por prazo mais próximo, depois menor valor restante)
 */
export function sortGoalsByPriority(goals: Goal[]): Goal[] {
  const rank = (kind: GoalKind): number => {
    if (kind === 'quitar_dividas') return 0
    if (kind === 'reserva_emergencia') return 1
    return 2
  }

  return [...goals].sort((a, b) => {
    const ra = rank(a.kind)
    const rb = rank(b.kind)
    if (ra !== rb) return ra - rb

    // Entre metas do mesmo nível, prazo mais próximo primeiro
    if (a.deadlineMonth && b.deadlineMonth && a.deadlineMonth !== b.deadlineMonth) {
      return a.deadlineMonth.localeCompare(b.deadlineMonth)
    }
    if (a.deadlineMonth && !b.deadlineMonth) return -1
    if (!a.deadlineMonth && b.deadlineMonth) return 1

    const remA = Math.max(0, a.targetCents - a.savedCents)
    const remB = Math.max(0, b.targetCents - b.savedCents)
    return remA - remB
  })
}

/**
 * Calcula sugestão de percentual a poupar, frequência de transferências e
 * faixas de aporte (pequeno 5%, médio 10%, alto 20% da renda média).
 */
export function computeSavingsRecommendation(
  transactions: Transaction[],
  debts: Debt[],
  goals: Goal[],
): SavingsRecommendation {
  const byMonth = new Map<string, number>()
  for (const t of transactions) {
    if (t.type !== 'income') continue
    const cents = toCents(t.amount)
    if (cents <= 0) continue
    const mk = getTxMonth(t)
    byMonth.set(mk, (byMonth.get(mk) ?? 0) + cents)
  }

  const incomeValues = [...byMonth.values()]
  const avgIncomeMonthlyCents =
    incomeValues.length > 0
      ? Math.round(incomeValues.reduce((s, c) => s + c, 0) / incomeValues.length)
      : 0

  const hasUrgentDebts = debts.some((d) => d.balanceCents > 0 && isEmergencyDebtType(d.type))
  const emergencyGoal = goals.find((g) => g.kind === 'reserva_emergencia')
  const hasCompleteEmergency =
    Boolean(emergencyGoal) &&
    emergencyGoal!.targetCents > 0 &&
    emergencyGoal!.savedCents >= emergencyGoal!.targetCents

  // Faixas em centavos inteiros: 5%, 10% e 20% da renda (ou padrão R$ 500 / R$ 1.200 / R$ 2.500 se sem renda)
  const smallCents =
    avgIncomeMonthlyCents > 0 ? Math.round((avgIncomeMonthlyCents * 5) / 100) : 50_000
  const mediumCents =
    avgIncomeMonthlyCents > 0 ? Math.round((avgIncomeMonthlyCents * 10) / 100) : 120_000
  const highCents =
    avgIncomeMonthlyCents > 0 ? Math.round((avgIncomeMonthlyCents * 20) / 100) : 250_000

  const suggestedPctOfIncome = hasUrgentDebts ? 5 : hasCompleteEmergency ? 15 : 10
  const suggestedFrequency: 'mensal' | 'quinzenal' =
    avgIncomeMonthlyCents >= 800_000 ? 'quinzenal' : 'mensal'

  const frequencyTip =
    suggestedFrequency === 'quinzenal'
      ? 'Transfira a cada 15 dias (logo ao cair salário e projetos) antes de pagar gastos variáveis.'
      : 'Faça a transferência automática no dia em que o salário cair, antes dos gastos do mês.'

  const priorityMessage = hasUrgentDebts
    ? 'Prioridade 1: quitar urgências (rotativo/cheque especial) antes de acelerar outras metas; mantenha apenas um aporte mínimo na reserva.'
    : !hasCompleteEmergency
      ? 'Prioridade 1: completar a Reserva de Emergência (3 a 6 meses dos gastos fixos) antes de direcionar valores altos para viagens ou outros objetivos.'
      : 'Reserva de Emergência completa! Agora você pode direcionar os aportes para as demais metas por prazo.'

  return {
    avgIncomeMonthlyCents,
    suggestedPctOfIncome,
    suggestedFrequency,
    frequencyTip,
    hasUrgentDebts,
    priorityMessage,
    tiers: [
      { id: 'pequeno', label: 'Aporte Pequeno', pctOfIncome: 5, monthlyCents: smallCents },
      { id: 'medio', label: 'Aporte Médio', pctOfIncome: 10, monthlyCents: mediumCents },
      { id: 'alto', label: 'Aporte Alto', pctOfIncome: 20, monthlyCents: highCents },
    ],
  }
}

export interface GoalYieldSimulation {
  monthsUntilDeadline: number | null
  monthsWithoutYield: number | null
  monthsWithYield: number | null
  estimatedMonthWithoutYield: string | null
  estimatedMonthWithYield: string | null
  meetsDeadlineWithYield: boolean | null
  /** Quanto sai do bolso do usuário até atingir a meta (com rendimento). */
  totalDepositedCents: number
  /** Quanto os juros compostos rendem até atingir a meta. */
  totalInterestEarnedCents: number
  /** Valor acumulado exatamente na data-limite (se houver prazo). */
  projectedAtDeadlineCents: number | null
  /** Quanto do valor na data-limite veio apenas dos juros. */
  projectedInterestAtDeadlineCents: number | null
  /** Valor mensal necessário SEM rendimento para bater o prazo exato. */
  requiredMonthlyNoYieldCents: number | null
  /** Valor mensal necessário COM rendimento seguro para bater o prazo exato. */
  requiredMonthlyWithYieldCents: number | null
}

/** Diferença em meses entre startMonthKey (YYYY-MM) e endMonthKey (YYYY-MM). */
export function monthsBetween(startMonthKey: string, endMonthKey: string): number {
  const [sy, sm] = startMonthKey.split('-').map(Number)
  const [ey, em] = endMonthKey.split('-').map(Number)
  if (!Number.isFinite(sy) || !Number.isFinite(sm) || !Number.isFinite(ey) || !Number.isFinite(em)) {
    return 0
  }
  return (ey - sy) * 12 + (em - sm)
}

function addMonthlyInterestCents(balanceCents: number, monthlyRateBps: number): number {
  if (balanceCents <= 0 || monthlyRateBps <= 0) return 0
  const num = BigInt(balanceCents) * BigInt(monthlyRateBps)
  // Arredondamento half-up em centavos inteiros
  return Number((num + 5000n) / 10000n)
}

function projectBalanceCents(
  initialSavedCents: number,
  monthlyDepositCents: number,
  monthlyRateBps: number,
  months: number,
): { finalBalanceCents: number; totalDepositedCents: number; totalInterestCents: number } {
  let balance = Math.max(0, initialSavedCents)
  let deposited = 0
  let interest = 0
  for (let i = 0; i < months; i++) {
    const gain = addMonthlyInterestCents(balance, monthlyRateBps)
    balance += gain + monthlyDepositCents
    interest += gain
    deposited += monthlyDepositCents
  }
  return { finalBalanceCents: balance, totalDepositedCents: deposited, totalInterestCents: interest }
}

/**
 * Simula uma meta comparando "só guardando" vs. "rendendo em renda fixa segura"
 * usando aritmética 100% em centavos inteiros + basis points (ex: 85 bps = 0,85%/mês).
 */
export function simulateGoalWithYield(
  goal: Pick<Goal, 'targetCents' | 'savedCents' | 'deadlineMonth'>,
  monthlyDepositCents: number,
  monthlyRateBps: number,
  startMonthKey: string,
): GoalYieldSimulation {
  const target = Math.max(0, goal.targetCents)
  const saved = Math.max(0, goal.savedCents)
  const remaining = Math.max(0, target - saved)
  const deposit = Math.max(0, Math.round(monthlyDepositCents))
  const rateBps = Math.max(0, Math.round(monthlyRateBps))

  const monthsUntilDeadline =
    goal.deadlineMonth && /^\d{4}-\d{2}$/.test(goal.deadlineMonth)
      ? Math.max(0, monthsBetween(startMonthKey, goal.deadlineMonth))
      : null

  const monthsWithoutYield =
    remaining === 0 ? 0 : deposit > 0 ? Math.ceil(remaining / deposit) : null
  const estimatedMonthWithoutYield =
    monthsWithoutYield !== null ? shiftMonth(startMonthKey, monthsWithoutYield) : null

  let monthsWithYield: number | null = null
  let totalDepositedCents = 0
  let totalInterestEarnedCents = 0

  if (remaining === 0) {
    monthsWithYield = 0
  } else if (deposit > 0 || (saved > 0 && rateBps > 0)) {
    let balance = saved
    let deposited = 0
    let interest = 0
    const MAX_MONTHS = 600 // 50 anos
    for (let m = 1; m <= MAX_MONTHS; m++) {
      const gain = addMonthlyInterestCents(balance, rateBps)
      balance += gain + deposit
      interest += gain
      deposited += deposit
      if (balance >= target) {
        monthsWithYield = m
        totalDepositedCents = deposited
        totalInterestEarnedCents = interest
        break
      }
    }
  }

  const estimatedMonthWithYield =
    monthsWithYield !== null ? shiftMonth(startMonthKey, monthsWithYield) : null
  const meetsDeadlineWithYield =
    goal.deadlineMonth && estimatedMonthWithYield
      ? estimatedMonthWithYield <= goal.deadlineMonth
      : null

  let projectedAtDeadlineCents: number | null = null
  let projectedInterestAtDeadlineCents: number | null = null
  let requiredMonthlyNoYieldCents: number | null = null
  let requiredMonthlyWithYieldCents: number | null = null

  if (monthsUntilDeadline !== null && monthsUntilDeadline > 0) {
    const proj = projectBalanceCents(saved, deposit, rateBps, monthsUntilDeadline)
    projectedAtDeadlineCents = proj.finalBalanceCents
    projectedInterestAtDeadlineCents = proj.totalInterestCents

    requiredMonthlyNoYieldCents =
      remaining === 0 ? 0 : Math.ceil(remaining / monthsUntilDeadline)

    // Busca binária exata em centavos para encontrar o menor aporte mensal que atinge o alvo no prazo
    if (remaining === 0) {
      requiredMonthlyWithYieldCents = 0
    } else {
      let lo = 0
      let hi = requiredMonthlyNoYieldCents
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2)
        const test = projectBalanceCents(saved, mid, rateBps, monthsUntilDeadline)
        if (test.finalBalanceCents >= target) {
          hi = mid
        } else {
          lo = mid + 1
        }
      }
      requiredMonthlyWithYieldCents = lo
    }
  }

  return {
    monthsUntilDeadline,
    monthsWithoutYield,
    monthsWithYield,
    estimatedMonthWithoutYield,
    estimatedMonthWithYield,
    meetsDeadlineWithYield,
    totalDepositedCents,
    totalInterestEarnedCents,
    projectedAtDeadlineCents,
    projectedInterestAtDeadlineCents,
    requiredMonthlyNoYieldCents,
    requiredMonthlyWithYieldCents,
  }
}
