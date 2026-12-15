// Simulador determinístico de quitação de dívidas (Bola de Neve, Avalanche e Híbrida).
// Toda aritmética financeira usa centavos inteiros e taxas em basis points (bps: 1% = 100 bps).
// Contexto brasileiro: rotativo de cartão e cheque especial SEMPRE entram em 1º lugar.
import type { Debt, DebtType } from '../types/finance'

export type DebtStrategyId = 'bola_de_neve' | 'avalanche' | 'hibrida'

export interface DebtPayoffOrderItem {
  debtId: string
  name: string
  type: DebtType
  isEmergencyPriority: boolean
  initialBalanceCents: number
  monthlyRateBps: number
  cetAnnualBps?: number
  paidOffMonthIndex: number | null
  paidOffMonthKey: string | null
  totalInterestCents: number
}

export interface DebtScheduleRow {
  monthIndex: number
  monthKey: string
  focusDebtName: string
  totalPaymentCents: number
  totalInterestCents: number
  totalPrincipalCents: number
  remainingBalanceCents: number
  paidOffThisMonth: string[]
}

export interface DebtStrategyResult {
  strategy: DebtStrategyId
  title: string
  subtitle: string
  suggestedMonthlyPaymentCents: number
  totalInterestCents: number
  totalPaidCents: number
  monthsToPayoff: number
  payoffMonthKey: string | null
  stalled: boolean
  pros: string[]
  cons: string[]
  order: DebtPayoffOrderItem[]
  schedule: DebtScheduleRow[]
}

export interface DebtComparisonResult {
  totalBalanceCents: number
  totalMinimumsCents: number
  extraMonthlyCents: number
  totalMonthlyBudgetCents: number
  hasEmergencyDebt: boolean
  strategies: Record<DebtStrategyId, DebtStrategyResult>
  bestByInterest: DebtStrategyId
  bestBySpeed: DebtStrategyId
  interestSavedVsWorstCents: number
}

const MAX_MONTHS = 360

export const DEBT_TYPE_LABELS: Record<DebtType, string> = {
  rotativo_cartao: 'Rotativo do cartão',
  cheque_especial: 'Cheque especial',
  emprestimo: 'Empréstimo pessoal',
  financiamento: 'Financiamento',
  outros: 'Outra dívida',
}

export function isEmergencyDebtType(type: DebtType): boolean {
  return type === 'rotativo_cartao' || type === 'cheque_especial'
}

/** Converte percentual (ex: 13.76) para basis points inteiros (1376). */
export function percentToBps(pct: number): number {
  if (!Number.isFinite(pct) || pct <= 0) return 0
  return Math.round(pct * 100)
}

export function formatBpsPercent(bps: number): string {
  const whole = Math.floor(bps / 100)
  const frac = Math.abs(bps % 100)
  return `${whole},${String(frac).padStart(2, '0')}%`
}

/**
 * Calcula juros mensais em centavos inteiros usando BigInt para evitar qualquer
 * imprecisão de ponto flutuante (arredondamento half-up em 10_000 bps = 100%).
 */
export function computeMonthlyInterestCents(balanceCents: number, monthlyRateBps: number): number {
  if (balanceCents <= 0 || monthlyRateBps <= 0) return 0
  const num = BigInt(balanceCents) * BigInt(monthlyRateBps) + 5000n
  return Number(num / 10000n)
}

/** Calcula taxa anual composta aproximada em bps usando aritmética inteira escalada (escala 10^8). */
export function compoundAnnualBpsFromMonthly(monthlyRateBps: number): number {
  if (monthlyRateBps <= 0) return 0
  const SCALE = 100_000_000n
  const factor = SCALE + BigInt(monthlyRateBps) * 10_000n
  let acc = SCALE
  for (let i = 0; i < 12; i++) {
    acc = (acc * factor + SCALE / 2n) / SCALE
  }
  const annualFraction = acc - SCALE
  return Number((annualFraction + 5_000n) / 10_000n)
}

function shiftMonth(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + delta, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

function sortDebtsForStrategy(
  debts: Debt[],
  strategy: DebtStrategyId,
  totalMonthlyBudgetCents: number,
): Debt[] {
  const quickWinThreshold = totalMonthlyBudgetCents * 3

  return [...debts].sort((a, b) => {
    // Regra brasileira obrigatória: rotativo do cartão e cheque especial SEMPRE vêm primeiro
    const aEmerg = isEmergencyDebtType(a.type) ? 0 : 1
    const bEmerg = isEmergencyDebtType(b.type) ? 0 : 1
    if (aEmerg !== bEmerg) return aEmerg - bEmerg

    // Entre dívidas emergenciais, maior juros primeiro (ou menor saldo na bola de neve)
    if (aEmerg === 0 && bEmerg === 0) {
      if (strategy === 'bola_de_neve') {
        return a.balanceCents - b.balanceCents || b.monthlyRateBps - a.monthlyRateBps
      }
      return b.monthlyRateBps - a.monthlyRateBps || a.balanceCents - b.balanceCents
    }

    if (strategy === 'bola_de_neve') {
      return a.balanceCents - b.balanceCents || b.monthlyRateBps - a.monthlyRateBps
    }

    if (strategy === 'avalanche') {
      return b.monthlyRateBps - a.monthlyRateBps || a.balanceCents - b.balanceCents
    }

    // Híbrida: vitórias rápidas (saldo <= 3x orçamento mensal) primeiro, depois maior juros
    const aQuick = a.balanceCents <= quickWinThreshold ? 0 : 1
    const bQuick = b.balanceCents <= quickWinThreshold ? 0 : 1
    if (aQuick !== bQuick) return aQuick - bQuick
    if (aQuick === 0) {
      return a.balanceCents - b.balanceCents || b.monthlyRateBps - a.monthlyRateBps
    }
    return b.monthlyRateBps - a.monthlyRateBps || a.balanceCents - b.balanceCents
  })
}

const STRATEGY_META: Record<
  DebtStrategyId,
  { title: string; subtitle: string; pros: string[]; cons: string[] }
> = {
  bola_de_neve: {
    title: 'Bola de Neve',
    subtitle: 'Menor saldo primeiro (após rotativo/cheque especial)',
    pros: [
      'Gera vitórias rápidas eliminando boletos menores logo nos primeiros meses',
      'Libera fluxo de caixa e motiva a manter a disciplina',
    ],
    cons: [
      'Costuma pagar um pouco mais de juros totais se uma dívida grande tiver taxa maior',
    ],
  },
  avalanche: {
    title: 'Avalanche',
    subtitle: 'Maior taxa de juros primeiro',
    pros: [
      'Matematicamente é a estratégia que paga menos juros no total',
      'Reduz o custo efetivo (CET) mais rápido',
    ],
    cons: [
      'Pode levar mais meses até quitar a primeira dívida se ela tiver saldo alto',
    ],
  },
  hibrida: {
    title: 'Híbrida',
    subtitle: 'Urgentes + vitórias rápidas, depois maiores juros',
    pros: [
      'Combina alívio rápido das dívidas pequenas com foco nos maiores juros depois',
      'Equilíbrio prático entre economia de juros e motivação',
    ],
    cons: [
      'Pode pagar ligeiramente mais juros que a Avalanche pura em alguns cenários',
    ],
  },
}

export function simulateDebtStrategy(
  debts: Debt[],
  extraMonthlyCents: number,
  strategy: DebtStrategyId,
  startMonthKey: string,
): DebtStrategyResult {
  const meta = STRATEGY_META[strategy]
  const activeDebts = debts.filter((d) => d.balanceCents > 0)
  const cleanExtra = Math.max(0, Math.round(extraMonthlyCents))
  const totalMinimumsCents = activeDebts.reduce((s, d) => s + Math.max(0, d.minimumPaymentCents), 0)
  const totalMonthlyBudgetCents = totalMinimumsCents + cleanExtra

  if (activeDebts.length === 0) {
    return {
      strategy,
      ...meta,
      suggestedMonthlyPaymentCents: 0,
      totalInterestCents: 0,
      totalPaidCents: 0,
      monthsToPayoff: 0,
      payoffMonthKey: null,
      stalled: false,
      order: [],
      schedule: [],
    }
  }

  const ordered = sortDebtsForStrategy(activeDebts, strategy, totalMonthlyBudgetCents)

  interface WorkingDebt {
    debt: Debt
    balanceCents: number
    interestPaidCents: number
    paidOffMonthIndex: number | null
    paidOffMonthKey: string | null
  }

  const working: WorkingDebt[] = ordered.map((debt) => ({
    debt,
    balanceCents: debt.balanceCents,
    interestPaidCents: 0,
    paidOffMonthIndex: null,
    paidOffMonthKey: null,
  }))

  const schedule: DebtScheduleRow[] = []
  let totalInterestCents = 0
  let totalPaidCents = 0
  let stalled = false

  for (let monthIndex = 1; monthIndex <= MAX_MONTHS; monthIndex++) {
    const alive = working.filter((w) => w.balanceCents > 0)
    if (alive.length === 0) break

    const mKey = shiftMonth(startMonthKey, monthIndex - 1)
    const balanceStartOfMonth = alive.reduce((s, w) => s + w.balanceCents, 0)
    const focusDebtName = alive[0].debt.name

    // 1) Aplica juros do mês em cada dívida ativa
    let monthInterestCents = 0
    for (const w of alive) {
      const interest = computeMonthlyInterestCents(w.balanceCents, w.debt.monthlyRateBps)
      w.balanceCents += interest
      w.interestPaidCents += interest
      monthInterestCents += interest
    }

    // 2) Orçamento disponível no mês (mínimos originais + extra: efeito bola de neve preserva mínimos já liberados!)
    let availableCents = totalMonthlyBudgetCents
    let monthPaidCents = 0
    const paidOffThisMonth: string[] = []

    // 2a) Paga primeiro o mínimo de cada dívida ativa
    for (const w of alive) {
      if (availableCents <= 0) break
      const minDue = Math.min(w.balanceCents, Math.max(0, w.debt.minimumPaymentCents))
      const pay = Math.min(availableCents, minDue)
      w.balanceCents -= pay
      availableCents -= pay
      monthPaidCents += pay
    }

    // 2b) Direciona todo o excedente (extra + mínimos liberados) seguindo a ordem da estratégia
    for (const w of alive) {
      if (availableCents <= 0) break
      if (w.balanceCents <= 0) continue
      const pay = Math.min(availableCents, w.balanceCents)
      w.balanceCents -= pay
      availableCents -= pay
      monthPaidCents += pay
    }

    // 3) Registra quitações deste mês
    for (const w of alive) {
      if (w.balanceCents === 0 && w.paidOffMonthIndex === null) {
        w.paidOffMonthIndex = monthIndex
        w.paidOffMonthKey = mKey
        paidOffThisMonth.push(w.debt.name)
      }
    }

    const remainingBalanceCents = working.reduce((s, w) => s + w.balanceCents, 0)
    const monthPrincipalCents = Math.max(0, monthPaidCents - monthInterestCents)

    totalInterestCents += monthInterestCents
    totalPaidCents += monthPaidCents

    schedule.push({
      monthIndex,
      monthKey: mKey,
      focusDebtName,
      totalPaymentCents: monthPaidCents,
      totalInterestCents: monthInterestCents,
      totalPrincipalCents: monthPrincipalCents,
      remainingBalanceCents,
      paidOffThisMonth,
    })

    // Detecta se a dívida total cresceu ou estagnou (juros >= pagamento total)
    if (remainingBalanceCents >= balanceStartOfMonth && monthIndex >= 3) {
      stalled = true
      break
    }

    if (remainingBalanceCents === 0) break
  }

  const remainingFinal = working.reduce((s, w) => s + w.balanceCents, 0)
  if (remainingFinal > 0) stalled = true

  const monthsToPayoff = schedule.length
  const payoffMonthKey = !stalled && schedule.length > 0 ? schedule[schedule.length - 1].monthKey : null

  const order: DebtPayoffOrderItem[] = working.map((w) => ({
    debtId: w.debt.id,
    name: w.debt.name,
    type: w.debt.type,
    isEmergencyPriority: isEmergencyDebtType(w.debt.type),
    initialBalanceCents: w.debt.balanceCents,
    monthlyRateBps: w.debt.monthlyRateBps,
    cetAnnualBps: w.debt.cetAnnualBps,
    paidOffMonthIndex: w.paidOffMonthIndex,
    paidOffMonthKey: w.paidOffMonthKey,
    totalInterestCents: w.interestPaidCents,
  }))

  return {
    strategy,
    ...meta,
    suggestedMonthlyPaymentCents: totalMonthlyBudgetCents,
    totalInterestCents,
    totalPaidCents,
    monthsToPayoff,
    payoffMonthKey,
    stalled,
    order,
    schedule,
  }
}

export function compareDebtStrategies(
  debts: Debt[],
  extraMonthlyCents: number,
  startMonthKey: string,
): DebtComparisonResult {
  const activeDebts = debts.filter((d) => d.balanceCents > 0)
  const cleanExtra = Math.max(0, Math.round(extraMonthlyCents))
  const totalBalanceCents = activeDebts.reduce((s, d) => s + d.balanceCents, 0)
  const totalMinimumsCents = activeDebts.reduce((s, d) => s + Math.max(0, d.minimumPaymentCents), 0)
  const hasEmergencyDebt = activeDebts.some((d) => isEmergencyDebtType(d.type))

  const strategies: Record<DebtStrategyId, DebtStrategyResult> = {
    bola_de_neve: simulateDebtStrategy(activeDebts, cleanExtra, 'bola_de_neve', startMonthKey),
    avalanche: simulateDebtStrategy(activeDebts, cleanExtra, 'avalanche', startMonthKey),
    hibrida: simulateDebtStrategy(activeDebts, cleanExtra, 'hibrida', startMonthKey),
  }

  const ids: DebtStrategyId[] = ['avalanche', 'hibrida', 'bola_de_neve']
  let bestByInterest: DebtStrategyId = 'avalanche'
  let bestBySpeed: DebtStrategyId = 'avalanche'
  let maxInterest = strategies.avalanche.totalInterestCents

  for (const id of ids) {
    const cur = strategies[id]
    if (cur.totalInterestCents < strategies[bestByInterest].totalInterestCents) {
      bestByInterest = id
    }
    if (cur.monthsToPayoff < strategies[bestBySpeed].monthsToPayoff) {
      bestBySpeed = id
    }
    if (cur.totalInterestCents > maxInterest) {
      maxInterest = cur.totalInterestCents
    }
  }

  return {
    totalBalanceCents,
    totalMinimumsCents,
    extraMonthlyCents: cleanExtra,
    totalMonthlyBudgetCents: totalMinimumsCents + cleanExtra,
    hasEmergencyDebt,
    strategies,
    bestByInterest,
    bestBySpeed,
    interestSavedVsWorstCents: Math.max(
      0,
      maxInterest - strategies[bestByInterest].totalInterestCents,
    ),
  }
}
