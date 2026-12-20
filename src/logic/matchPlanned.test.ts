import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Transaction } from '../types/finance'
import {
  applyPlannedMatches,
  getUnconfirmedPlanned,
  matchPlanned,
  type BankItemForMatch,
} from './matchPlanned.ts'

function planned(id: string, patch: Partial<Transaction>): Transaction {
  return {
    id,
    type: 'expense',
    amount: 150,
    description: 'Conta de luz',
    categoryId: 'exp-moradia',
    date: '2026-12-10',
    status: 'pending',
    isFixed: true,
    createdAt: '2026-12-01T00:00:00Z',
    ...patch,
  }
}

function bank(patch: Partial<BankItemForMatch>): BankItemForMatch {
  return {
    type: 'expense',
    amount: 150,
    date: '2026-12-10',
    description: 'PAGTO EQUATORIAL ENERGIA',
    categoryId: 'exp-casa',
    ...patch,
  }
}

describe('matchPlanned', () => {
  it('casa sozinho quando valor e tipo são iguais na mesma data', () => {
    const r = matchPlanned([bank({})], [planned('luz', {})])
    assert.equal(r.exact.get(0), 'luz')
    assert.equal(r.suggestions.size, 0)
  })

  it('aceita diferença de centavos', () => {
    const r = matchPlanned([bank({ amount: 150.03 })], [planned('luz', {})])
    assert.equal(r.exact.get(0), 'luz')
  })

  it('não reutiliza o mesmo previsto para dois lançamentos do banco', () => {
    const r = matchPlanned(
      [bank({ date: '2026-12-12' }), bank({ date: '2026-12-10' })],
      [planned('luz', {})],
    )
    // Fica com o de data mais próxima.
    assert.equal(r.exact.get(1), 'luz')
    assert.equal(r.exact.has(0), false)
    assert.equal(r.exact.size, 1)
  })

  it('casa cada lançamento com um previsto diferente quando há dois iguais', () => {
    const r = matchPlanned(
      [bank({ date: '2026-12-10' }), bank({ date: '2026-12-11' })],
      [planned('a', { date: '2026-12-10' }), planned('b', { date: '2026-12-11' })],
    )
    assert.equal(r.exact.get(0), 'a')
    assert.equal(r.exact.get(1), 'b')
  })

  it('respeita a tolerância de 3 dias', () => {
    assert.equal(matchPlanned([bank({ date: '2026-12-13' })], [planned('luz', {})]).exact.get(0), 'luz')
    assert.equal(matchPlanned([bank({ date: '2026-12-07' })], [planned('luz', {})]).exact.get(0), 'luz')
    assert.equal(matchPlanned([bank({ date: '2026-12-14' })], [planned('luz', {})]).exact.size, 0)
  })

  it('não casa tipos diferentes (gasto x ganho)', () => {
    const r = matchPlanned([bank({ type: 'income' })], [planned('luz', {})])
    assert.equal(r.exact.size, 0)
    assert.equal(r.suggestions.size, 0)
  })

  it('valor diferente com mesma categoria vira sugestão, não casa sozinho', () => {
    const r = matchPlanned(
      [bank({ type: 'income', amount: 10237.55, description: 'CREDITO SALARIO', categoryId: 'inc-salario', date: '2026-12-05' })],
      [planned('sal', { type: 'income', amount: 7223, description: 'Salário', categoryId: 'inc-salario', date: '2026-12-05' })],
    )
    assert.equal(r.exact.size, 0)
    assert.equal(r.suggestions.get(0), 'sal')
  })

  it('valor diferente com descrição parecida vira sugestão', () => {
    const r = matchPlanned(
      [bank({ amount: 187.4, description: 'PAGTO EQUATORIAL ENERGIA', categoryId: 'exp-outros' })],
      [planned('luz', { description: 'Equatorial (luz)', categoryId: 'exp-outros' })],
    )
    assert.equal(r.suggestions.get(0), 'luz')
  })

  it('valor diferente sem nada em comum não sugere', () => {
    const r = matchPlanned(
      [bank({ amount: 42, description: 'PADARIA PAO QUENTE', categoryId: 'exp-mercado' })],
      [planned('luz', {})],
    )
    assert.equal(r.suggestions.size, 0)
  })

  it('categoria genérica (outros) sozinha não basta para sugerir', () => {
    const r = matchPlanned(
      [bank({ amount: 42, description: 'PADARIA', categoryId: 'exp-outros' })],
      [planned('x', { description: 'Dentista', categoryId: 'exp-outros' })],
    )
    assert.equal(r.suggestions.size, 0)
  })

  it('transferência do banco nunca casa', () => {
    const r = matchPlanned([bank({ isTransfer: true })], [planned('luz', {})])
    assert.equal(r.exact.size, 0)
    assert.equal(r.suggestions.size, 0)
  })

  it('ignora previstos já pagos, já ligados ao banco ou marcados como transferência', () => {
    const r = matchPlanned(
      [bank({})],
      [
        planned('pago', { status: 'paid' }),
        planned('banco', { externalId: 'pluggy:1' }),
        planned('transf', { isTransfer: true }),
      ],
    )
    assert.equal(r.exact.size, 0)
  })

  it('previsto que casou sozinho não aparece também como sugestão', () => {
    const r = matchPlanned(
      [bank({}), bank({ amount: 160, description: 'Conta de luz' })],
      [planned('luz', {})],
    )
    assert.equal(r.exact.get(0), 'luz')
    assert.equal(r.suggestions.size, 0)
  })
})

describe('applyPlannedMatches', () => {
  it('marca o previsto como pago com data, valor e id do banco', () => {
    const [t] = applyPlannedMatches(
      [planned('sal', { type: 'income', amount: 7223 })],
      [{ plannedId: 'sal', externalId: 'pluggy:9', paidAt: '2026-12-06', amount: 10237.55 }],
    )
    assert.equal(t.status, 'paid')
    assert.equal(t.paidAt, '2026-12-06')
    assert.equal(t.amount, 10237.55)
    assert.equal(t.externalId, 'pluggy:9')
  })
})

describe('getUnconfirmedPlanned', () => {
  it('lista pendentes vencidos ou que vencem em até 3 dias', () => {
    const list = getUnconfirmedPlanned(
      [
        planned('vencido', { date: '2026-12-05' }),
        planned('logo', { date: '2026-12-23' }),
        planned('longe', { date: '2026-12-28' }),
        planned('pago', { date: '2026-12-05', status: 'paid' }),
        planned('banco', { date: '2026-12-05', externalId: 'pluggy:1' }),
      ],
      '2026-12-20',
    )
    assert.deepEqual(list.map((t) => t.id), ['vencido', 'logo'])
  })
})
