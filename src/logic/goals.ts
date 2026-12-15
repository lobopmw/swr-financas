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
