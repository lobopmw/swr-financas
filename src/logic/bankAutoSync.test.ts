import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  AUTO_SYNC_MIN_GAP_MS,
  addDismissed,
  mergePending,
  parsePendingState,
  prunePending,
  shouldAutoSync,
  syncWindow,
  type PendingQueueItem,
} from './bankAutoSync.ts'

const item = (id: string, date = '2026-12-10'): PendingQueueItem & { tag?: string } => ({
  externalId: `pluggy:${id}`,
  date,
})

describe('shouldAutoSync', () => {
  const now = 1_800_000_000_000
  it('busca se nunca buscou', () => {
    assert.equal(shouldAutoSync(null, now), true)
  })
  it('não busca de novo antes de 10 min', () => {
    assert.equal(shouldAutoSync(now - 60_000, now), false)
    assert.equal(shouldAutoSync(now - AUTO_SYNC_MIN_GAP_MS + 1, now), false)
  })
  it('busca depois de 10 min', () => {
    assert.equal(shouldAutoSync(now - AUTO_SYNC_MIN_GAP_MS, now), true)
  })
  it('não trava se o relógio voltou', () => {
    assert.equal(shouldAutoSync(now + 3_600_000, now), true)
  })
})

describe('syncWindow', () => {
  const today = new Date(2026, 11, 20, 15, 30)
  it('sem sincronização anterior: últimos 30 dias até hoje', () => {
    assert.deepEqual(syncWindow(null, today), { from: '2026-11-20', to: '2026-12-20' })
  })
  it('com última sincronização: volta 3 dias', () => {
    assert.deepEqual(syncWindow('2026-12-18', today), { from: '2026-12-15', to: '2026-12-20' })
  })
  it('vira o mês e o ano', () => {
    assert.deepEqual(syncWindow('2027-01-02', new Date(2027, 0, 5)), {
      from: '2026-12-30',
      to: '2027-01-05',
    })
  })
  it('data inválida cai nos 30 dias', () => {
    assert.deepEqual(syncWindow('lixo', today), { from: '2026-11-20', to: '2026-12-20' })
  })
  it('última sincronização no futuro não passa de hoje', () => {
    assert.deepEqual(syncWindow('2027-02-01', today), { from: '2026-12-20', to: '2026-12-20' })
  })
})

describe('mergePending', () => {
  it('não repete o que já está na fila e conta só as novidades', () => {
    const r = mergePending([item('a')], [item('a'), item('b')], [])
    assert.deepEqual(
      r.items.map((i) => i.externalId),
      ['pluggy:a', 'pluggy:b'],
    )
    assert.equal(r.added, 1)
  })
  it('deixa de fora o que já foi importado e tira da fila', () => {
    const r = mergePending([item('a'), item('b')], [item('c')], ['pluggy:a', 'pluggy:c'])
    assert.deepEqual(r.items.map((i) => i.externalId), ['pluggy:b'])
    assert.equal(r.added, 0)
  })
  it('dispensados não voltam', () => {
    const r = mergePending([], [item('a'), item('b')], [], ['pluggy:b'])
    assert.deepEqual(r.items.map((i) => i.externalId), ['pluggy:a'])
  })
  it('ignora item sem id do banco e ordena por data', () => {
    const r = mergePending(
      [],
      [item('x', '2026-12-12'), { date: '2026-12-01' }, item('y', '2026-12-05')],
      [],
    )
    assert.deepEqual(r.items.map((i) => i.externalId), ['pluggy:y', 'pluggy:x'])
    assert.equal(r.added, 2)
  })
  it('mantém os dados que já estavam na fila (não troca pelo novo)', () => {
    const old = { ...item('a'), tag: 'fila' }
    const r = mergePending([old], [{ ...item('a'), tag: 'novo' }], [])
    assert.equal(r.items[0].tag, 'fila')
  })
})

describe('prunePending', () => {
  it('tira importados', () => {
    assert.deepEqual(
      prunePending([item('a'), item('b')], ['pluggy:a']).map((i) => i.externalId),
      ['pluggy:b'],
    )
  })
  it('devolve a mesma lista se nada mudou', () => {
    const q = [item('a')]
    assert.equal(prunePending(q, ['pluggy:z']), q)
    assert.equal(prunePending(q, []), q)
  })
})

describe('addDismissed', () => {
  it('não repete e guarda só os mais recentes', () => {
    assert.deepEqual(addDismissed(['a', 'b'], ['b', 'c'], 3), ['a', 'b', 'c'])
    assert.deepEqual(addDismissed(['a', 'b', 'c'], ['d'], 3), ['b', 'c', 'd'])
  })
})

describe('parsePendingState', () => {
  it('aguenta vazio e corrompido', () => {
    assert.deepEqual(parsePendingState(null), { items: [], dismissed: [], lastAttemptAt: null })
    assert.deepEqual(parsePendingState('{x'), { items: [], dismissed: [], lastAttemptAt: null })
  })
  it('filtra itens inválidos', () => {
    const s = parsePendingState(
      JSON.stringify({ items: [item('a'), { date: '2026-01-01' }, null], dismissed: ['x', 1], lastAttemptAt: 5 }),
    )
    assert.deepEqual(s.items.map((i) => i.externalId), ['pluggy:a'])
    assert.deepEqual(s.dismissed, ['x'])
    assert.equal(s.lastAttemptAt, 5)
  })
})
