import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  compareDebtStrategies,
  compoundAnnualBpsFromMonthly,
  computeMonthlyInterestCents,
  formatBpsPercent,
  percentToBps,
  simulateDebtStrategy,
} from './debtPayoff.ts'
import type { Debt } from '../types/finance.ts'

function debt(
  partial: Partial<Debt> & {
    id: string
    name: string
    type: Debt['type']
    balanceCents: number
    monthlyRateBps: number
    minimumPaymentCents: number
  },
): Debt {
  return {
    dueDay: 10,
    createdAt: '2026-12-01T00:00:00Z',
    ...partial,
  }
}

describe('debtPayoff (simulador em centavos inteiros e prioridade brasileira)', () => {
  it('calcula juros mensais em centavos inteiros sem erro de ponto flutuante', () => {
    // R$ 1.000,00 (100000 cents) a 13,76% a.m. (1376 bps) = R$ 137,60 (13760 cents)
    assert.equal(computeMonthlyInterestCents(100_000, 1376), 13_760)
    assert.equal(percentToBps(13.76), 1376)
    assert.equal(formatBpsPercent(1376), '13,76%')
    // 10% a.m. composto por 12 meses = 213,84% a.a.
    assert.equal(compoundAnnualBpsFromMonthly(1000), 21_384)
  })

  it('coloca rotativo do cartão e cheque especial SEMPRE primeiro, mesmo na Bola de Neve', () => {
    const debts: Debt[] = [
      debt({
        id: 'd-small',
        name: 'Empréstimo Pequeno',
        type: 'emprestimo',
        balanceCents: 100_000, // R$ 1.000 (menor saldo!)
        monthlyRateBps: 200, // 2% a.m.
        minimumPaymentCents: 20_000,
      }),
      debt({
        id: 'd-rotativo',
        name: 'Rotativo BB',
        type: 'rotativo_cartao',
        balanceCents: 300_000, // R$ 3.000 (saldo maior, mas é rotativo!)
        monthlyRateBps: 1376, // 13,76% a.m.
        cetAnnualBps: 50_123,
        minimumPaymentCents: 60_000,
      }),
      debt({
        id: 'd-cheque',
        name: 'Cheque Especial',
        type: 'cheque_especial',
        balanceCents: 200_000, // R$ 2.000
        monthlyRateBps: 800, // 8% a.m.
        minimumPaymentCents: 40_000,
      }),
    ]

    const snowball = simulateDebtStrategy(debts, 80_000, 'bola_de_neve', '2027-01')
    // As 2 primeiras posições da ordem DEVEM ser rotativo/cheque especial (emergenciais)
    assert.equal(snowball.order[0].isEmergencyPriority, true)
    assert.equal(snowball.order[1].isEmergencyPriority, true)
    assert.equal(snowball.order[2].debtId, 'd-small')
    assert.equal(snowball.stalled, false)
  })

  it('Avalanche economiza juros em relação à Bola de Neve quando a dívida maior tem juros bem mais altos', () => {
    const debts: Debt[] = [
      debt({
        id: 'd-low',
        name: 'Financiamento',
        type: 'financiamento',
        balanceCents: 300_000, // R$ 3.000
        monthlyRateBps: 100, // 1% a.m.
        minimumPaymentCents: 30_000,
      }),
      debt({
        id: 'd-high',
        name: 'Empréstimo Caro',
        type: 'emprestimo',
        balanceCents: 600_000, // R$ 6.000
        monthlyRateBps: 600, // 6% a.m.
        minimumPaymentCents: 50_000,
      }),
    ]

    const cmp = compareDebtStrategies(debts, 70_000, '2027-01')
    assert.equal(cmp.bestByInterest, 'avalanche')
    assert.ok(
      cmp.strategies.avalanche.totalInterestCents < cmp.strategies.bola_de_neve.totalInterestCents,
      'Avalanche deveria pagar menos juros totais que Bola de Neve',
    )
    assert.ok(cmp.interestSavedVsWorstCents > 0)
  })

  it('detecta cenário travado (stalled) quando o pagamento mensal não cobre nem os juros', () => {
    const debts: Debt[] = [
      debt({
        id: 'd-trap',
        name: 'Rotativo Alto',
        type: 'rotativo_cartao',
        balanceCents: 1_000_000, // R$ 10.000
        monthlyRateBps: 1500, // 15% a.m. -> R$ 1.500/mês só de juros
        minimumPaymentCents: 50_000, // R$ 500/mês (menor que os juros!)
      }),
    ]

    const res = simulateDebtStrategy(debts, 0, 'avalanche', '2027-01')
    assert.equal(res.stalled, true)
    assert.equal(res.payoffMonthKey, null)
  })

  it('reaproveita o mínimo da dívida quitada na próxima dívida (efeito bola de neve)', () => {
    const debts: Debt[] = [
      debt({
        id: 'd1',
        name: 'Dívida 1',
        type: 'emprestimo',
        balanceCents: 100_000, // R$ 1.000
        monthlyRateBps: 0,
        minimumPaymentCents: 50_000, // R$ 500
      }),
      debt({
        id: 'd2',
        name: 'Dívida 2',
        type: 'emprestimo',
        balanceCents: 200_000, // R$ 2.000
        monthlyRateBps: 0,
        minimumPaymentCents: 50_000, // R$ 500
      }),
    ]

    // Orçamento mensal total = R$ 1.000 (mínimos) + R$ 0 extra = R$ 1.000/mês.
    // Total de dívidas = R$ 3.000 sem juros -> deve quitar em exatamente 3 meses!
    const res = simulateDebtStrategy(debts, 0, 'bola_de_neve', '2027-01')
    assert.equal(res.monthsToPayoff, 3)
    assert.equal(res.payoffMonthKey, '2027-03')
    assert.equal(res.totalPaidCents, 300_000)
  })
})
