import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Transaction } from '../types/finance'
import { findOwnAccountPairs, getTransferIds, looksLikeInternalTransfer } from './transfers.ts'

function tx(id: string, patch: Partial<Transaction>): Transaction {
  return {
    id,
    type: 'expense',
    amount: 100,
    description: 'Compra',
    categoryId: 'exp-outros',
    date: '2026-12-10',
    status: 'paid',
    isFixed: false,
    externalId: `pluggy:${id}`,
    createdAt: '2026-12-20T00:00:00Z',
    ...patch,
  }
}

describe('looksLikeInternalTransfer', () => {
  it('reconhece movimentações internas do BB', () => {
    for (const d of [
      'BB Rende Fácil',
      'Resgate BB Rende Facil',
      'Contr BB Crédito 13º Salário',
      'Pgto BB Crédito',
      'Pagto cartão crédito',
      'Pagamento de Fatura Ourocard',
      'Aplicação Poupança',
      'Transferência entre contas',
    ]) {
      assert.equal(looksLikeInternalTransfer(d), true, d)
    }
  })

  it('não marca gastos e ganhos comuns', () => {
    for (const d of [
      'Compra com Cartão - POSTO SHELL',
      'Pix enviado - Maria',
      'Salário',
      'Pagamento de boleto - ENERGISA',
      'Tarifa pacote de serviços',
    ]) {
      assert.equal(looksLikeInternalTransfer(d), false, d)
    }
  })
})

describe('findOwnAccountPairs', () => {
  it('casa saída e entrada de mesmo valor em até 1 dia', () => {
    const pairs = findOwnAccountPairs([
      { type: 'expense', amount: 500, date: '2026-12-05', description: 'Pix enviado' },
      { type: 'income', amount: 500, date: '2026-12-06', description: 'Pix recebido' },
      { type: 'expense', amount: 80, date: '2026-12-05', description: 'Pix enviado' },
      { type: 'income', amount: 80, date: '2026-12-09', description: 'Pix recebido' },
    ])
    assert.deepEqual([...pairs].sort(), [0, 1])
  })
})

describe('getTransferIds', () => {
  it('respeita a marcação do usuário e só aplica a regra em lançamentos do banco', () => {
    const ids = getTransferIds([
      tx('a', { description: 'BB Rende Fácil' }),
      tx('b', { description: 'BB Rende Fácil', isTransfer: false }),
      tx('c', { description: 'BB Rende Fácil', externalId: undefined }),
      tx('d', { description: 'Mercado', isTransfer: true, externalId: undefined }),
      tx('e', { description: 'Pix enviado', amount: 300 }),
      tx('f', { description: 'Pix recebido', amount: 300, type: 'income' }),
    ])
    assert.deepEqual([...ids].sort(), ['a', 'd', 'e', 'f'])
  })
})
