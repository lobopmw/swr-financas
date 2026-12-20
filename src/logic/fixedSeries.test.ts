import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Transaction } from '../types/finance'
import {
  applyToFutureSeries,
  findFutureSeriesIds,
  findSeriesMonths,
  fixedSeriesChanged,
} from './fixedSeries.ts'

function tx(id: string, patch: Partial<Transaction>): Transaction {
  return {
    id,
    type: 'income',
    amount: 3000,
    description: 'Projeto ESMAT',
    categoryId: 'inc-projetos',
    date: '2027-01-10',
    status: 'pending',
    isFixed: true,
    createdAt: '2026-12-01T00:00:00Z',
    ...patch,
  }
}

const original = tx('jan', {})
const series = [
  tx('dez', { date: '2026-12-10', status: 'paid', paidAt: '2026-12-10' }),
  original,
  tx('fev', { date: '2027-02-10' }),
  tx('mar', { date: '2027-03-10' }),
  tx('abr', { date: '2027-04-10' }),
]

describe('fixedSeriesChanged', () => {
  it('pergunta só quando um fixo muda valor, descrição ou categoria', () => {
    assert.equal(fixedSeriesChanged(original, { ...original, amount: 4000 }), true)
    assert.equal(fixedSeriesChanged(original, { ...original, description: 'ESMAT novo' }), true)
    assert.equal(fixedSeriesChanged(original, { ...original, categoryId: 'outra' }), true)
    assert.equal(fixedSeriesChanged(original, { ...original, description: ' projeto esmat ' }), false)
    assert.equal(fixedSeriesChanged(original, { ...original }), false)
    assert.equal(fixedSeriesChanged({ ...original, isFixed: false }, { ...original, amount: 4000 }), false)
    assert.equal(fixedSeriesChanged(original, { ...original, amount: 4000, isFixed: false }), false)
  })
})

describe('findFutureSeriesIds', () => {
  it('casa as próximas ocorrências da mesma série', () => {
    assert.deepEqual(findFutureSeriesIds(original, series), ['fev', 'mar', 'abr'])
  })

  it('não toca o passado nem o próprio lançamento', () => {
    const ids = findFutureSeriesIds(original, series)
    assert.ok(!ids.includes('dez'))
    assert.ok(!ids.includes('jan'))
  })

  it('não toca as já pagas/recebidas, parciais, do banco ou transferências', () => {
    const list = [
      original,
      tx('pago', { date: '2027-02-10', status: 'paid', paidAt: '2027-02-10' }),
      tx('parcial', { date: '2027-03-10', paidAmount: 500 }),
      tx('banco', { date: '2027-04-10', externalId: 'pluggy:1' }),
      tx('transf', { date: '2027-05-10', isTransfer: true }),
      tx('ok', { date: '2027-06-10' }),
    ]
    assert.deepEqual(findFutureSeriesIds(original, list), ['ok'])
  })

  it('não toca outro tipo, outra descrição nem lançamentos não fixos', () => {
    const list = [
      original,
      tx('gasto', { date: '2027-02-10', type: 'expense' }),
      tx('outro', { date: '2027-02-10', description: 'Projeto TCE' }),
      tx('avulso', { date: '2027-02-10', isFixed: false }),
      tx('ok', { date: '2027-02-10', description: '  projeto  esmat ' }),
    ]
    assert.deepEqual(findFutureSeriesIds(original, list), ['ok'])
  })

  it('lançamento não fixo não tem série', () => {
    assert.deepEqual(findFutureSeriesIds({ ...original, isFixed: false }, series), [])
  })
})

describe('applyToFutureSeries', () => {
  it('usa a descrição ANTERIOR para achar a série e preserva data, mês e status', () => {
    const list = [
      ...series,
      tx('adiado', { date: '2027-05-10', budgetMonth: '2027-06' }),
    ]
    const result = applyToFutureSeries(
      original,
      { amount: 4000, description: 'Projeto ESMAT 2027', categoryId: 'inc-outros' },
      list,
    )
    assert.equal(result.updated, 4)
    const byId = new Map(result.transactions.map((t) => [t.id, t]))
    for (const id of ['fev', 'mar', 'abr', 'adiado']) {
      const t = byId.get(id)!
      assert.equal(t.amount, 4000)
      assert.equal(t.description, 'Projeto ESMAT 2027')
      assert.equal(t.categoryId, 'inc-outros')
      assert.equal(t.status, 'pending')
    }
    assert.equal(byId.get('fev')!.date, '2027-02-10')
    assert.equal(byId.get('adiado')!.budgetMonth, '2027-06')
    assert.equal(byId.get('dez')!.amount, 3000)
    assert.equal(byId.get('jan')!.amount, 3000)
  })

  it('sem ocorrências futuras devolve a mesma lista', () => {
    const result = applyToFutureSeries(original, { amount: 4000, description: 'x', categoryId: 'y' }, [original])
    assert.equal(result.updated, 0)
    assert.equal(result.transactions.length, 1)
  })
})

describe('findSeriesMonths', () => {
  it('lista os meses que já têm a série, pagos ou não', () => {
    assert.deepEqual(
      [...findSeriesMonths(original, [...series, tx('x', { date: '2027-02-10', type: 'expense' })])].sort(),
      ['2026-12', '2027-01', '2027-02', '2027-03', '2027-04'],
    )
  })
})
