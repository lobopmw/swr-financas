import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  detectHiddenExpenses,
  maskSensitiveText,
  toCents,
} from './hiddenExpenses.ts'
import type { Category, CreditCardItem, Transaction } from '../types/finance.ts'

const categories: Category[] = [
  { id: 'exp-lazer', name: 'Lazer', type: 'expense', color: '#ec4899', icon: 'utensils', active: true },
  { id: 'exp-saude', name: 'Saúde', type: 'expense', color: '#ef4444', icon: 'heart-pulse', active: true },
  { id: 'exp-mercado', name: 'Mercado', type: 'expense', color: '#22c55e', icon: 'shopping-cart', active: true },
  { id: 'exp-outros', name: 'Outros', type: 'expense', color: '#64748b', icon: 'tag', active: true },
]

function tx(partial: Partial<Transaction> & { id: string; description: string; amount: number; date: string }): Transaction {
  return {
    type: 'expense',
    categoryId: 'exp-outros',
    status: 'paid',
    isFixed: false,
    createdAt: '2026-11-01T00:00:00Z',
    ...partial,
  }
}

function card(partial: Partial<CreditCardItem> & { id: string; monthKey: string; description: string; amount: number; date: string }): CreditCardItem {
  return {
    cardName: 'Banco do Brasil',
    categoryId: 'exp-outros',
    createdAt: '2026-11-01T00:00:00Z',
    ...partial,
  }
}

describe('hiddenExpenses (detecção determinística em centavos)', () => {
  it('converte valores para centavos inteiros sem erro de float', () => {
    assert.equal(toCents(19.99), 1999)
    assert.equal(toCents(0.1 + 0.2), 30)
    assert.equal(toCents(17663.26), 1766326)
  })

  it('mascara CPF, CNPJ e números longos de conta/cartão', () => {
    const masked = maskSensitiveText('PIX CPF 123.456.789-01 CONTA 000186700200')
    assert.ok(!masked.includes('123.456.789-01'))
    assert.ok(!masked.includes('000186700200'))
    assert.ok(masked.includes('[CPF]'))
    assert.ok(masked.includes('[NUM]'))
  })

  it('detecta assinaturas recorrentes em múltiplos meses e calcula mensal/anual em centavos', () => {
    const cardItems: CreditCardItem[] = [
      card({ id: 'c1', monthKey: '2026-11', description: 'DL *Spotify Stockholm', amount: 23.9, date: '2026-11-08', categoryId: 'exp-lazer' }),
      card({ id: 'c2', monthKey: '2026-12', description: 'DL *Spotify Stockholm', amount: 23.9, date: '2026-12-08', categoryId: 'exp-lazer' }),
    ]

    const report = detectHiddenExpenses('2026-12', [], cardItems, categories)
    const sub = report.findings.find((f) => f.kind === 'subscription')
    assert.ok(sub, 'deveria detectar assinatura do Spotify')
    assert.equal(sub.monthlyCents, 2390)
    assert.equal(sub.annualCents, 28680)
    assert.equal(sub.occurrences, 2)
  })

  it('detecta cobrança duplicada em até 3 dias e ignora se for mais distante', () => {
    const cardItems: CreditCardItem[] = [
      card({ id: 'd1', monthKey: '2026-12', description: 'RESTAURANTE PATU PALMAS', amount: 27.0, date: '2026-12-10', categoryId: 'exp-lazer' }),
      card({ id: 'd2', monthKey: '2026-12', description: 'RESTAURANTE PATU PALMAS', amount: 27.0, date: '2026-12-11', categoryId: 'exp-lazer' }),
      // Distante (> 3 dias): não é duplicidade
      card({ id: 'd3', monthKey: '2026-12', description: 'PADARIA CENTRAL', amount: 15.0, date: '2026-12-01', categoryId: 'exp-mercado' }),
      card({ id: 'd4', monthKey: '2026-12', description: 'PADARIA CENTRAL', amount: 15.0, date: '2026-12-20', categoryId: 'exp-mercado' }),
    ]

    const report = detectHiddenExpenses('2026-12', [], cardItems, categories)
    const dups = report.findings.filter((f) => f.kind === 'duplicate')
    assert.equal(dups.length, 1)
    assert.equal(dups[0].monthlyCents, 2700)
  })

  it('detecta tarifas, IOF e encargos rotativos', () => {
    const cardItems: CreditCardItem[] = [
      card({ id: 'f1', monthKey: '2026-12', description: 'ENCARGOS FINANC ROTATIVO', amount: 86.22, date: '2026-12-01' }),
      card({ id: 'f2', monthKey: '2026-12', description: 'IOF DIAR ROT PF', amount: 2.26, date: '2026-12-03' }),
    ]

    const report = detectHiddenExpenses('2026-12', [], cardItems, categories)
    const fees = report.findings.filter((f) => f.kind === 'fee')
    assert.equal(fees.length, 2)
    assert.equal(report.feesMonthlyCents, 8848)
  })

  it('detecta categoria em alta (>= 20% e >= R$ 50 acima da média anterior)', () => {
    const txs: Transaction[] = [
      tx({ id: 't1', description: 'Supermercado A', amount: 400, date: '2026-10-10', categoryId: 'exp-mercado' }),
      tx({ id: 't2', description: 'Supermercado B', amount: 400, date: '2026-11-10', categoryId: 'exp-mercado' }),
      tx({ id: 't3', description: 'Supermercado C', amount: 650, date: '2026-12-10', categoryId: 'exp-mercado' }),
    ]

    const report = detectHiddenExpenses('2026-12', txs, [], categories)
    const spike = report.findings.find((f) => f.kind === 'category_spike' && f.categoryId === 'exp-mercado')
    assert.ok(spike, 'deveria detectar alta em Mercado')
    assert.equal(spike.monthlyCents, 25000) // R$ 650 - R$ 400 = R$ 250,00
  })

  it('ignora faturas consolidadas de cartão (isCreditCard) para não duplicar com cardItems', () => {
    const txs: Transaction[] = [
      tx({ id: 'inv1', description: 'Banco do Brasil', amount: 15000, date: '2026-12-11', isCreditCard: true }),
    ]
    const report = detectHiddenExpenses('2026-12', txs, [], categories)
    assert.equal(report.findings.length, 0)
  })
})
