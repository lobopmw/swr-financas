import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  describeBankFreshness,
  formatUpdatedAgo,
  oldestBankUpdate,
  withBankUpdatedAt,
} from './bankFreshness.ts'
import { parseCardLimitsSnapshot, summarizeCardLimits } from './cardLimits.ts'
import { parseBalanceSnapshot, summarizeCheckingBalance } from './projectedBalance.ts'

const H = 3600_000
const NOW = Date.parse('2026-12-24T14:00:00Z')
const READ = '2026-12-24T00:00:00.000Z'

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

describe('hora dos dados do banco', () => {
  const accounts = withBankUpdatedAt(
    [
      { id: 'c', itemId: 'i1', type: 'CREDIT', creditLimit: 5000, availableCreditLimit: 100 },
      { id: 'b', itemId: 'i1', type: 'BANK', subtype: 'CHECKING_ACCOUNT', balance: 10 },
    ],
    [{ id: 'i1', lastUpdatedAt: READ }],
  )

  it('usa a leitura do banco, não a hora da consulta', () => {
    for (const snap of [summarizeCardLimits(accounts, NOW), summarizeCheckingBalance(accounts, NOW)]) {
      assert.ok(snap)
      assert.equal(snap.bankUpdatedAt, Date.parse(READ))
      assert.equal(describeBankFreshness(snap, NOW), 'dados do banco de há 14 h')
    }
  })

  it('sobrevive ao armazenamento local', () => {
    const limits = summarizeCardLimits(accounts, NOW)
    assert.deepEqual(parseCardLimitsSnapshot(JSON.stringify(limits)), limits)
    const balance = summarizeCheckingBalance(accounts, NOW)
    assert.deepEqual(parseBalanceSnapshot(JSON.stringify(balance)), balance)
  })

  it('sem a hora do banco, diz só quando consultou', () => {
    assert.equal(describeBankFreshness({ fetchedAt: NOW - H }, NOW), 'consultado há 1 h')
  })

  it('várias conexões: vale a leitura mais antiga; se faltar uma, não inventa', () => {
    const later = '2026-12-24T09:00:00.000Z'
    assert.equal(oldestBankUpdate([{ bankUpdatedAt: later }, { bankUpdatedAt: READ }]), Date.parse(READ))
    assert.equal(oldestBankUpdate([{ bankUpdatedAt: READ }, { bankUpdatedAt: null }]), undefined)
    assert.equal(oldestBankUpdate([]), undefined)
  })
})
