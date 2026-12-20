/**
 * Sincronização automática do banco (Open Finance): decide quando buscar, qual
 * período pedir e o que entra na fila "pendentes de revisão". Nada aqui importa
 * sozinho: a fila só é mostrada no Painel e passa pela tela de revisão de sempre.
 *
 * Lógica pura, idêntica no web e no APK.
 */

/** Busca a cada 30 min enquanto o app está aberto e em primeiro plano. */
export const AUTO_SYNC_INTERVAL_MS = 30 * 60 * 1000
/** Mesmo abrindo e fechando o app várias vezes, no máximo uma busca a cada 10 min. */
export const AUTO_SYNC_MIN_GAP_MS = 10 * 60 * 1000
/** Quantos ids dispensados guardar (os mais recentes), para a lista não crescer sem fim. */
export const MAX_DISMISSED_IDS = 1000

export interface PendingQueueItem {
  externalId?: string
  date: string
}

export interface BankPendingState<T extends PendingQueueItem> {
  items: T[]
  /** Ids do banco que você dispensou: não voltam para a fila. */
  dismissed: string[]
  /** Última tentativa de busca automática (ms), com ou sem sucesso. */
  lastAttemptAt: number | null
}

export function emptyPendingState<T extends PendingQueueItem>(): BankPendingState<T> {
  return { items: [], dismissed: [], lastAttemptAt: null }
}

/** Pode buscar agora? Respeita o intervalo mínimo desde a última tentativa. */
export function shouldAutoSync(
  lastAttemptAt: number | null,
  now: number,
  minGapMs: number = AUTO_SYNC_MIN_GAP_MS,
): boolean {
  if (lastAttemptAt == null || !Number.isFinite(lastAttemptAt)) return true
  // Relógio voltou no tempo: não fica travado esperando.
  if (lastAttemptAt > now) return true
  return now - lastAttemptAt >= minGapMs
}

function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Período da busca: desde a última sincronização confirmada menos 3 dias (o banco
 * às vezes mostra o lançamento com atraso) ou, se nunca sincronizou, os últimos
 * 30 dias. Sempre até hoje.
 */
export function syncWindow(
  bankLastSync: string | null,
  today: Date = new Date(),
): { from: string; to: string } {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const m = bankLastSync ? /^(\d{4})-(\d{2})-(\d{2})/.exec(bankLastSync) : null
  if (m) {
    start.setFullYear(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - 3)
  } else {
    start.setDate(start.getDate() - 30)
  }
  const to = toIso(today)
  const from = toIso(start)
  return { from: from > to ? to : from, to }
}

/**
 * Junta o que acabou de vir do banco com a fila. Fica de fora o que já foi
 * importado, o que você dispensou e o que já está na fila; sai da fila o que
 * foi importado nesse meio-tempo (em outro aparelho, por exemplo).
 * Devolve a fila nova (por data) e quantos itens são novidade.
 */
export function mergePending<T extends PendingQueueItem>(
  queue: T[],
  fetched: T[],
  importedIds: Iterable<string>,
  dismissedIds: Iterable<string> = [],
): { items: T[]; added: number } {
  const blocked = new Set<string>(importedIds)
  for (const id of dismissedIds) blocked.add(id)
  const seen = new Set<string>()
  const items: T[] = []
  for (const item of queue) {
    const id = item.externalId
    if (!id || blocked.has(id) || seen.has(id)) continue
    seen.add(id)
    items.push(item)
  }
  let added = 0
  for (const item of fetched) {
    const id = item.externalId
    if (!id || blocked.has(id) || seen.has(id)) continue
    seen.add(id)
    items.push(item)
    added++
  }
  items.sort((a, b) => a.date.localeCompare(b.date))
  return { items, added }
}

/** Tira da fila o que já foi importado (ou dispensado). Mantém a mesma lista se nada mudou. */
export function prunePending<T extends PendingQueueItem>(
  queue: T[],
  removeIds: Iterable<string>,
): T[] {
  const remove = new Set(removeIds)
  if (remove.size === 0) return queue
  const next = queue.filter((i) => i.externalId && !remove.has(i.externalId))
  return next.length === queue.length ? queue : next
}

/** Acrescenta ids dispensados, sem repetir e guardando só os mais recentes. */
export function addDismissed(
  dismissed: string[],
  ids: Iterable<string>,
  max: number = MAX_DISMISSED_IDS,
): string[] {
  const set = new Set(dismissed)
  for (const id of ids) {
    if (!id) continue
    set.delete(id)
    set.add(id)
  }
  const all = [...set]
  return all.length > max ? all.slice(all.length - max) : all
}

/** Lê o estado salvo com tolerância a dado velho/corrompido. */
export function parsePendingState<T extends PendingQueueItem>(raw: string | null): BankPendingState<T> {
  if (!raw) return emptyPendingState<T>()
  try {
    const data = JSON.parse(raw) as Partial<BankPendingState<T>>
    const items = Array.isArray(data.items)
      ? data.items.filter(
          (i): i is T =>
            Boolean(i) && typeof i.externalId === 'string' && typeof i.date === 'string',
        )
      : []
    const dismissed = Array.isArray(data.dismissed)
      ? data.dismissed.filter((id): id is string => typeof id === 'string')
      : []
    const lastAttemptAt =
      typeof data.lastAttemptAt === 'number' && Number.isFinite(data.lastAttemptAt)
        ? data.lastAttemptAt
        : null
    return { items, dismissed, lastAttemptAt }
  } catch {
    return emptyPendingState<T>()
  }
}
