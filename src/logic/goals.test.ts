import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  computeEmergencyFundTarget,
  computeSavingsRecommendation,
  monthsBetween,
  simulateGoalContributions,
  simulateGoalWithYield,
  sortGoalsByPriority,
} from './goals.ts'
import type { Debt, Goal, Transaction } from '../types/finance.ts'

function tx(
  partial: Partial<Transaction> & {
    id: string
    type: Transaction['type']
    amount: number
    date: string
  },
): Transaction {
  return {
    description: 'Item',
    categoryId: 'exp-moradia',
    status: 'paid',
    isFixed: true,
    createdAt: '2026-12-01T00:00:00Z',
    ...partial,
  }
}

describe('goals (metas e reserva de emergência em centavos inteiros)', () => {
  it('calcula reserva de emergência (3 e 6 meses) a partir da média dos gastos fixos reais', () => {
    const txs: Transaction[] = [
      // Mês 1: fixos = R$ 4.000
      tx({ id: 't1', type: 'expense', amount: 2500, date: '2026-11-05', isFixed: true }),
      tx({ id: 't2', type: 'expense', amount: 1500, date: '2026-11-10', isFixed: true }),
      // Não-fixo e cartão devem ser ignorados quando há fixos
      tx({ id: 't3', type: 'expense', amount: 5000, date: '2026-11-11', isFixed: false }),
      tx({ id: 't4', type: 'expense', amount: 15000, date: '2026-11-11', isFixed: true, isCreditCard: true }),
      // Mês 2: fixos = R$ 6.000
      tx({ id: 't5', type: 'expense', amount: 6000, date: '2026-12-05', isFixed: true }),
    ]

    // Média mensal de fixos = (4.000 + 6.000) / 2 = R$ 5.000 (500.000 centavos)
    const est = computeEmergencyFundTarget(txs, 6)
    assert.equal(est.monthsSampled, 2)
    assert.equal(est.usedFallbackNonFixed, false)
    assert.equal(est.avgFixedMonthlyCents, 500_000)
    assert.equal(est.target3MonthsCents, 1_500_000) // R$ 15.000
    assert.equal(est.target6MonthsCents, 3_000_000) // R$ 30.000
  })

  it('simula tempo até atingir a meta e verifica cumprimento de prazo', () => {
    const sim = simulateGoalContributions(
      { targetCents: 1_000_000, savedCents: 250_000, deadlineMonth: '2027-06' }, // Faltam R$ 7.500
      150_000, // R$ 1.500/mês -> exatamente 5 meses
      '2027-01',
    )
    assert.equal(sim.remainingCents, 750_000)
    assert.equal(sim.progressPct, 25)
    assert.equal(sim.monthsToReach, 5)
    assert.equal(sim.estimatedMonthKey, '2027-06')
    assert.equal(sim.meetsDeadline, true)
  })

  it('retorna 0 meses e 100% quando a meta já foi atingida', () => {
    const sim = simulateGoalContributions(
      { targetCents: 500_000, savedCents: 600_000 },
      100_000,
      '2027-01',
    )
    assert.equal(sim.remainingCents, 0)
    assert.equal(sim.progressPct, 100)
    assert.equal(sim.monthsToReach, 0)
  })

  it('ordena metas por prioridade: urgências (quitar dívidas) -> reserva -> demais metas', () => {
    const goals: Goal[] = [
      { id: 'g-viagem', name: 'Viagem', kind: 'viagem', targetCents: 800_000, savedCents: 0, protected: false, createdAt: '' },
      { id: 'g-reserva', name: 'Reserva', kind: 'reserva_emergencia', targetCents: 3_000_000, savedCents: 0, protected: true, createdAt: '' },
      { id: 'g-divida', name: 'Quitar Rotativo', kind: 'quitar_dividas', targetCents: 300_000, savedCents: 0, protected: true, createdAt: '' },
    ]

    const sorted = sortGoalsByPriority(goals)
    assert.equal(sorted[0].id, 'g-divida')
    assert.equal(sorted[1].id, 'g-reserva')
    assert.equal(sorted[2].id, 'g-viagem')
  })

  it('gera faixas de aporte (5%, 10%, 20%) e alerta prioridade quando há dívida emergencial', () => {
    const txs: Transaction[] = [
      tx({ id: 'inc1', type: 'income', amount: 15000, date: '2026-12-05', isFixed: true }),
    ]
    const debts: Debt[] = [
      {
        id: 'd1',
        name: 'Rotativo',
        type: 'rotativo_cartao',
        balanceCents: 200_000,
        monthlyRateBps: 1376,
        minimumPaymentCents: 50_000,
        dueDay: 11,
        createdAt: '',
      },
    ]

    const rec = computeSavingsRecommendation(txs, debts, [])
    assert.equal(rec.avgIncomeMonthlyCents, 1_500_000)
    assert.equal(rec.hasUrgentDebts, true)
    assert.equal(rec.tiers[0].monthlyCents, 75_000) // 5% = R$ 750
    assert.equal(rec.tiers[1].monthlyCents, 150_000) // 10% = R$ 1.500
    assert.equal(rec.tiers[2].monthlyCents, 300_000) // 20% = R$ 3.000
    assert.equal(rec.suggestedFrequency, 'quinzenal')
  })

  it('simula meta com rendimento seguro (centavos + bps) e calcula aporte exato para o prazo', () => {
    assert.equal(monthsBetween('2027-01', '2030-01'), 36)
    // Meta de R$ 30.000 em 36 meses com 0,85%/mês (85 bps)
    const sim = simulateGoalWithYield(
      { targetCents: 3_000_000, savedCents: 0, deadlineMonth: '2030-01' },
      80_000, // R$ 800/mês
      85,
      '2027-01',
    )
    assert.equal(sim.monthsUntilDeadline, 36)
    assert.equal(sim.monthsWithoutYield, 38)
    // Com juros de 0,85%/mês, R$ 800/mês chega ANTES dos 36 meses!
    assert.ok(sim.monthsWithYield !== null && sim.monthsWithYield < 36)
    assert.equal(sim.meetsDeadlineWithYield, true)
    assert.ok(sim.totalInterestEarnedCents > 0)
    // Aporte exato para bater em 36 meses com rendimento é menor que sem rendimento (R$ 833,34)
    assert.equal(sim.requiredMonthlyNoYieldCents, 83_334)
    assert.ok(
      sim.requiredMonthlyWithYieldCents !== null &&
        sim.requiredMonthlyWithYieldCents < sim.requiredMonthlyNoYieldCents,
    )
  })
})
