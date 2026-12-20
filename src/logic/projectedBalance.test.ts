import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  formatUpdatedAgo,
  isCheckingAccount,
  parseBalanceSnapshot,
  projectMonthEnd,
  summarizeCheckingBalance,
  type ProjectableTransaction,
} from './projectedBalance.ts'

const checking = (id: string, balance: unknown, name = 'Conta Corrente') => ({
  id,
  type: 'BANK',
  subtype: 'CHECKING_ACCOUNT',
  name,
  number: '12345-6',
  balance,
  currencyCode: 'BRL',
})

describe('summarizeCheckingBalance', () => {
  it('soma só contas correntes (não cartão, não poupança)', () => {
    const snap = summarizeCheckingBalance(
      [
        checking('a', 1500.5),
        checking('b', -200.25, 'Conta 2'),
        { id: 'c', type: 'CREDIT', subtype: 'CREDIT_CARD', name: 'Ourocard', balance: 3000 },
        { id: 'd', type: 'BANK', subtype: 'SAVINGS_ACCOUNT', name: 'Poupança', balance: 9000 },
        { id: 'e', type: 'INVESTMENT', subtype: 'FIXED_INCOME', name: 'CDB', balance: 5000 },
      ],
      1000,
    )
    assert.ok(snap)
    assert.equal(snap.total, 1300.25)
    assert.deepEqual(
      snap.accounts.map((a) => a.id),
      ['a', 'b'],
    )
    assert.equal(snap.fetchedAt, 1000)
  })

  it('sem saldo numérico (função antiga) devolve null', () => {
    assert.equal(summarizeCheckingBalance([checking('a', undefined)], 1), null)
    assert.equal(summarizeCheckingBalance([checking('a', '100')], 1), null)
    assert.equal(summarizeCheckingBalance([], 1), null)
  })

  it('ignora conta em outra moeda', () => {
    assert.equal(isCheckingAccount({ ...checking('a', 1), currencyCode: 'USD' }), false)
  })
})

const tx = (p: Partial<ProjectableTransaction> & { id: string }): ProjectableTransaction => ({
  type: 'expense',
  amount: 100,
  status: 'pending',
  date: '2026-12-10',
  ...p,
})

describe('projectMonthEnd', () => {
  it('saldo + a receber - a pagar do mês', () => {
    const p = projectMonthEnd(
      1000,
      [
        tx({ id: '1', type: 'income', amount: 2000 }),
        tx({ id: '2', amount: 300 }),
        tx({ id: '3', amount: 250.5 }),
        tx({ id: '4', amount: 999, date: '2027-01-05' }), // outro mês
      ],
      '2026-12',
    )
    assert.equal(p.receivable, 2000)
    assert.equal(p.receivableCount, 1)
    assert.equal(p.payable, 550.5)
    assert.equal(p.payableCount, 2)
    assert.equal(p.projected, 2449.5)
  })

  it('ignora transferências e itens pagos; usa o que falta do parcial', () => {
    const p = projectMonthEnd(
      500,
      [
        tx({ id: '1', amount: 400, status: 'paid' }),
        tx({ id: '2', amount: 400, isTransfer: true }),
        tx({ id: '3', amount: 400 }), // reconhecida como transferência pela descrição
        tx({ id: '4', amount: 400, paidAmount: 150 }),
        tx({ id: '5', type: 'income', amount: 800, status: 'paid' }),
      ],
      '2026-12',
      new Set(['3']),
    )
    assert.equal(p.payable, 250)
    assert.equal(p.payableCount, 1)
    assert.equal(p.receivable, 0)
    assert.equal(p.projected, 250)
  })

  it('conta atrasada movida para o mês (budgetMonth) entra', () => {
    const p = projectMonthEnd(
      100,
      [
        tx({ id: '1', amount: 180, date: '2026-12-15', budgetMonth: '2027-01' }),
        tx({ id: '2', amount: 50, date: '2026-12-20' }),
      ],
      '2027-01',
    )
    assert.equal(p.payable, 180)
    assert.equal(p.projected, -80)
  })
})

describe('formatUpdatedAgo', () => {
  it('formata o tempo desde a busca', () => {
    const now = 10 * 24 * 3600 * 1000
    assert.equal(formatUpdatedAgo(now - 20_000, now), 'agora mesmo')
    assert.equal(formatUpdatedAgo(now - 5 * 60_000, now), 'há 5 min')
    assert.equal(formatUpdatedAgo(now - 3 * 3600_000, now), 'há 3 h')
    assert.equal(formatUpdatedAgo(now - 26 * 3600_000, now), 'há 1 dia')
    assert.equal(formatUpdatedAgo(now + 60_000, now), 'agora mesmo')
  })
})

describe('parseBalanceSnapshot', () => {
  it('lê o que foi salvo e recusa dado quebrado', () => {
    const snap = summarizeCheckingBalance([checking('a', 10)], 5)
    assert.deepEqual(parseBalanceSnapshot(JSON.stringify(snap)), snap)
    assert.equal(parseBalanceSnapshot(null), null)
    assert.equal(parseBalanceSnapshot('{'), null)
    assert.equal(parseBalanceSnapshot('{"total":1,"fetchedAt":1,"accounts":[]}'), null)
  })
})
