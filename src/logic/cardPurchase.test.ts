import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { CreditCardItem, Transaction } from '../types/finance'
import {
  addInstallmentPurchase,
  installmentConversionBlock,
  removeInstallmentPurchase,
  splitInstallments,
  type InstallmentPurchase,
} from './cardPurchase.ts'

function tx(id: string, patch: Partial<Transaction> = {}): Transaction {
  return {
    id,
    type: 'expense',
    amount: 1000,
    description: 'Cartão BB',
    categoryId: 'exp-cartao',
    date: '2027-01-11',
    status: 'pending',
    isFixed: false,
    isCreditCard: true,
    createdAt: '2026-12-01T00:00:00Z',
    ...patch,
  }
}

const livros: InstallmentPurchase = {
  description: 'Escola Mariana - Livros',
  amount: 5000,
  count: 12,
  categoryId: 'exp-educacao',
  date: '2027-01-10',
  firstMonth: '2027-01',
  cardBrand: 'VISA',
}

function add(purchase: InstallmentPurchase, list: Transaction[], items: CreditCardItem[] = [], ids: string[] = []) {
  const result = addInstallmentPurchase(purchase, list, items, ids)
  if (!result.ok) assert.fail(result.error)
  return result
}

const sum = (list: { amount: number }[]) =>
  list.reduce((s, x) => s + Math.round(x.amount * 100), 0) / 100

describe('splitInstallments', () => {
  it('fecha no total, com os centavos na primeira', () => {
    const parts = splitInstallments(5000, 12)
    assert.equal(parts[0], 416.74)
    assert.ok(parts.slice(1).every((p) => p === 416.66))
    assert.equal(sum(parts.map((amount) => ({ amount }))), 5000)
  })
})

describe('addInstallmentPurchase', () => {
  it('soma na fatura que existe e cria prevista nos meses sem fatura', () => {
    const r = add(livros, [tx('jan')])
    assert.equal(r.cardItems.length, 12)
    assert.equal(sum(r.cardItems), 5000)
    assert.equal(r.transactions.length, 12)
    assert.equal(sum(r.transactions), 6000)
    assert.equal(r.transactions.find((t) => t.id === 'jan')!.amount, 1416.74)
    assert.equal(r.lastMonth, '2027-12')
    // Fatura prevista vence no dia da fatura do cartão (11), não no da compra (10).
    assert.ok(r.transactions.every((t) => t.date.endsWith('-11')))
    assert.ok(r.transactions.every((t) => t.isCreditCard && t.description === 'Cartão BB'))
    assert.deepEqual([r.cardItems[0].installment, r.cardItems[11].installment], ['01/12', '12/12'])
    assert.ok(r.cardItems.every((it) => it.categoryId === 'exp-educacao'))
  })

  it('substitui o lançamento editado e as cópias, sem confundi-los com a fatura', () => {
    const list = [
      tx('livros', { amount: 5000, description: 'Escola Mariana - Livros', date: '2027-01-10' }),
      tx('copia', { amount: 5000, description: 'Escola Mariana - Livros', date: '2027-02-10' }),
      tx('jan'),
    ]
    const r = add(livros, list, [], ['livros', 'copia'])
    assert.equal(r.cardName, 'Cartão BB')
    assert.equal(sum(r.transactions), 6000)
    assert.ok(!r.transactions.some((t) => t.id === 'livros' || t.id === 'copia'))
  })

  it('usa o mês do Painel da fatura e respeita meses curtos', () => {
    const adiada = tx('adiada', { date: '2027-01-31', budgetMonth: '2027-02' })
    const r = add({ ...livros, date: '2027-01-31', firstMonth: '2027-02', count: 2 }, [adiada])
    assert.equal(r.transactions.find((t) => t.id === 'adiada')!.amount, 3500)
    assert.deepEqual(r.cardItems.slice(0, 2).map((it) => it.date), ['2027-02-28', '2027-03-31'])
  })

  it('recusa fatura já paga e parcelas inválidas', () => {
    const paga = addInstallmentPurchase(livros, [tx('jan', { status: 'paid' })], [])
    assert.ok(!paga.ok && paga.error.includes('já está paga'))
    assert.equal(addInstallmentPurchase({ ...livros, count: 1 }, [], []).ok, false)
    assert.equal(addInstallmentPurchase({ ...livros, count: 25 }, [], []).ok, false)
    assert.equal(addInstallmentPurchase({ ...livros, amount: 0.05 }, [], []).ok, false)
  })
})

describe('installmentConversionBlock', () => {
  it('barra lançamento do banco, pago e a própria fatura; libera a compra', () => {
    const item = { ...add(livros, [tx('jan')]).cardItems[0] }
    assert.ok(installmentConversionBlock(tx('a', { externalId: 'pluggy:1' }), []))
    assert.ok(installmentConversionBlock(tx('a', { status: 'paid' }), []))
    assert.ok(installmentConversionBlock(tx('a', { paidAmount: 10 }), []))
    assert.ok(installmentConversionBlock(tx('jan'), [item]))
    assert.equal(installmentConversionBlock(tx('a', { description: 'Livros' }), [item]), null)
  })
})

describe('removeInstallmentPurchase', () => {
  it('desfaz tudo e volta ao que era', () => {
    const before = [tx('jan', { rolloverNote: 'Nota antiga' })]
    const r = add(livros, before)
    const undone = removeInstallmentPurchase(r.cardItems[0].purchaseId!, r.transactions, r.cardItems)
    assert.equal(undone.removed, 12)
    assert.deepEqual(undone.transactions, before)
    assert.deepEqual(undone.cardItems, [])
  })

  it('preserva faturas pagas e totais oficiais importados', () => {
    const r = add(livros, [tx('jan'), tx('fev', { date: '2027-02-11' })])
    const list = r.transactions.map((t) => (t.id === 'jan' ? { ...t, status: 'paid' as const } : t))
    const undone = removeInstallmentPurchase(r.cardItems[0].purchaseId!, list, r.cardItems, [
      {
        id: '2027-02',
        monthKey: '2027-02',
        cardName: 'Cartão BB',
        isOpenInvoice: true,
        invoiceTotal: 1416.66,
        updatedAt: '',
      },
    ])
    assert.equal(undone.removed, 11)
    assert.deepEqual(undone.cardItems.map((it) => it.monthKey), ['2027-01'])
    assert.deepEqual(undone.transactions.map((t) => [t.id, t.amount]), [
      ['jan', 1416.74],
      ['fev', 1416.66],
    ])
  })
})
