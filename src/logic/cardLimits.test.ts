import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  cardKey,
  cardLimitUsage,
  parseCardLimitsSnapshot,
  parseHiddenCards,
  splitHiddenCards,
  summarizeCardLimits,
} from './cardLimits.ts'

const card = (id: string, creditLimit: unknown, availableCreditLimit: unknown, extra = {}) => ({
  id,
  type: 'CREDIT',
  subtype: 'CREDIT_CARD',
  name: `Cartão ${id}`,
  number: 'xxxx-1234',
  currencyCode: 'BRL',
  creditLimit,
  availableCreditLimit,
  ...extra,
})

describe('summarizeCardLimits', () => {
  it('guarda total, disponível, final do cartão e a hora da busca', () => {
    assert.deepEqual(summarizeCardLimits([card('a', 5000, 3200.456)], 99), {
      cards: [{ id: 'a', name: 'Cartão a', lastDigits: '1234', total: 5000, available: 3200.46 }],
      found: 1,
      fetchedAt: 99,
    })
  })

  it('valor ausente fica null, não zero', () => {
    const snap = summarizeCardLimits([card('a', 5000, null), card('b', undefined, 700)], 1)
    assert.deepEqual(
      snap.cards.map((c) => [c.total, c.available]),
      [
        [5000, null],
        [null, 700],
      ],
    )
  })

  it('sem nenhum limite: lista vazia, mas conta os cartões que vieram', () => {
    const none = summarizeCardLimits([card('a', null, null), card('b', NaN, '10')], 1)
    assert.deepEqual(none, { cards: [], found: 2, fetchedAt: 1 })
    assert.deepEqual(summarizeCardLimits([], 1), { cards: [], found: 0, fetchedAt: 1 })
  })

  it('disponível zero é um valor válido', () => {
    assert.equal(summarizeCardLimits([card('a', 5000, 0)], 1).cards[0].available, 0)
  })

  it('lista cada cartão, mesmo com limites iguais, sem somar', () => {
    const snap = summarizeCardLimits([card('a', 5000, 3000), card('b', 5000, 3000)], 1)
    assert.deepEqual(
      snap.cards.map((c) => [c.id, c.total, c.available]),
      [
        ['a', 5000, 3000],
        ['b', 5000, 3000],
      ],
    )
  })

  it('ignora conta corrente e cartão em outra moeda', () => {
    const checking = card('c', 900, 900, { type: 'BANK', subtype: 'CHECKING_ACCOUNT' })
    const dollar = card('d', 900, 900, { currencyCode: 'USD' })
    assert.deepEqual(summarizeCardLimits([checking, dollar], 1), { cards: [], found: 0, fetchedAt: 1 })
    assert.equal(summarizeCardLimits([checking, card('a', 1, 1)], 1).cards.length, 1)
  })
})

describe('cardLimitUsage', () => {
  it('usado = total - disponível', () => {
    assert.deepEqual(cardLimitUsage({ total: 5000, available: 3200.1 }), { used: 1799.9, pct: 36 })
  })
  it('não calcula se faltar um dos dois', () => {
    assert.equal(cardLimitUsage({ total: null, available: 100 }), null)
    assert.equal(cardLimitUsage({ total: 100, available: null }), null)
  })
  it('disponível zero = 100% usado', () => {
    assert.deepEqual(cardLimitUsage({ total: 5000, available: 0 }), { used: 5000, pct: 100 })
  })
  it('disponível maior que o total = nada usado', () => {
    assert.deepEqual(cardLimitUsage({ total: 5000, available: 5300 }), { used: 0, pct: 0 })
  })
  it('disponível negativo (estourado): barra para em 100%', () => {
    assert.deepEqual(cardLimitUsage({ total: 1000, available: -200 }), { used: 1200, pct: 100 })
  })
  it('total zero não divide por zero', () => {
    assert.equal(cardLimitUsage({ total: 0, available: 0 }), null)
  })
})

describe('parseCardLimitsSnapshot', () => {
  it('volta igual ao que foi guardado', () => {
    const snap = summarizeCardLimits([card('a', 5000, 0), card('b', null, 10)], 5)
    assert.deepEqual(parseCardLimitsSnapshot(JSON.stringify(snap)), snap)
  })
  it('busca sem limite continua guardada (não vira null)', () => {
    const snap = summarizeCardLimits([card('a', null, null)], 5)
    assert.deepEqual(parseCardLimitsSnapshot(JSON.stringify(snap)), snap)
  })
  it('aceita o formato da primeira versão, sem found', () => {
    const raw = '{"fetchedAt":1,"cards":[{"id":"a","name":"x","lastDigits":"","total":10,"available":5}]}'
    assert.equal(parseCardLimitsSnapshot(raw)?.found, 1)
  })
  it('dado corrompido vira null', () => {
    for (const raw of [null, '', '{', 'null', '[]', '{"fetchedAt":1}'])
      assert.equal(parseCardLimitsSnapshot(raw), null)
  })
})

describe('cartões ocultos', () => {
  const { cards } = summarizeCardLimits([card('a', 5000, 100), card('b', 5000, 200)], 1)

  it('oculta só o cartão escolhido e mantém o outro', () => {
    const { visible, hidden } = splitHiddenCards(cards, [cardKey(cards[0])])
    assert.deepEqual([visible.map((c) => c.id), hidden.map((c) => c.id)], [['b'], ['a']])
  })
  it('chave desconhecida não oculta nada', () => {
    assert.equal(splitHiddenCards(cards, ['z']).visible.length, 2)
  })
  it('continua oculto se o id mudar ao reconectar o banco', () => {
    const again = summarizeCardLimits([card('a', 5000, 100, { id: 'novo' })], 2).cards
    assert.equal(splitHiddenCards(again, [cardKey(cards[0])]).hidden.length, 1)
  })
  it('sem o final do cartão, usa o id', () => {
    assert.equal(cardKey({ id: 'a', name: 'X', lastDigits: '' }), 'a')
  })
  it('lista guardada corrompida vira vazia', () => {
    for (const raw of [null, '', '{', '{}', 'null']) assert.deepEqual(parseHiddenCards(raw), [])
    assert.deepEqual(parseHiddenCards('["a",1,null]'), ['a'])
  })
})
