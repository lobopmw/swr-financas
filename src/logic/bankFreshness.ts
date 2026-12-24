/**
 * De quando são os dados do banco (Open Finance).
 *
 * O app consulta a Pluggy várias vezes por dia, mas a conexão do Meu Pluggy só
 * busca no banco a cada 24 h. Por isso a tela mostra a hora em que o banco foi
 * lido, e não a hora em que o app perguntou.
 *
 * Lógica pura, arquivo idêntico no web (swr-financas) e no APK
 * (swr-financas-mobile): ao mudar um, copie para o outro.
 */

/** "agora mesmo", "há 5 min", "há 2 h", "há 3 dias". */
export function formatUpdatedAgo(fetchedAt: number, now: number): string {
  const diff = Math.max(0, now - fetchedAt)
  const min = Math.floor(diff / 60000)
  if (min < 1) return 'agora mesmo'
  if (min < 60) return `há ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `há ${h} h`
  const d = Math.floor(h / 24)
  return d === 1 ? 'há 1 dia' : `há ${d} dias`
}

/** Explicação curta, ao lado dos valores que vêm do banco. */
export const BANK_DELAY_NOTE =
  'O banco é lido 1 vez por dia: o que você usou depois disso ainda não aparece aqui.'

/** Marca em cada conta a hora em que a conexão dela leu o banco. */
export function withBankUpdatedAt<A extends { itemId: string }>(
  accounts: A[],
  items: { id: string; lastUpdatedAt: string | null }[],
): (A & { bankUpdatedAt?: string | null })[] {
  const byItem = new Map(items.map((i) => [i.id, i.lastUpdatedAt]))
  return accounts.map((a) => ({ ...a, bankUpdatedAt: byItem.get(a.itemId) ?? null }))
}

/** Hora (ms) da leitura mais antiga do banco entre as contas; undefined se alguma não informou. */
export function oldestBankUpdate(
  accounts: { bankUpdatedAt?: string | null }[],
): number | undefined {
  if (accounts.length === 0) return undefined
  const times = accounts.map((a) => Date.parse(a.bankUpdatedAt ?? ''))
  return times.every(Number.isFinite) ? Math.min(...times) : undefined
}

/** Lê a hora guardada; dado antigo ou quebrado fica sem ela. */
export function bankUpdatedAtField(v: unknown): { bankUpdatedAt?: number } {
  return typeof v === 'number' && Number.isFinite(v) ? { bankUpdatedAt: v } : {}
}

/** "dados do banco de há 14 h" ou, se a hora não veio, "consultado há 5 min". */
export function describeBankFreshness(
  snap: { fetchedAt: number; bankUpdatedAt?: number },
  now: number,
): string {
  if (snap.bankUpdatedAt === undefined) return `consultado ${formatUpdatedAgo(snap.fetchedAt, now)}`
  const ago = formatUpdatedAgo(snap.bankUpdatedAt, now)
  return ago === 'agora mesmo' ? 'dados do banco de agora' : `dados do banco de ${ago}`
}
