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
  'Compras e pagamentos feitos depois dessa atualização ainda não aparecem aqui.'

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

/** Intervalo entre as leituras do banco no Meu Pluggy. */
export const BANK_READ_INTERVAL_MS = 24 * 60 * 60 * 1000

/**
 * Previsão da próxima leitura do banco: última + 24 h. É estimativa (o Meu
 * Pluggy não informa a hora marcada), por isso "cerca de". Passou um dia inteiro
 * do previsto: a conexão provavelmente parou.
 */
export function describeNextBankRead(bankUpdatedAt: number, now: number): string {
  const left = bankUpdatedAt + BANK_READ_INTERVAL_MS - now
  if (left <= -BANK_READ_INTERVAL_MS) return 'atualização atrasada, confira a conexão no Meu Pluggy'
  if (left <= 0) return 'próxima atualização a qualquer momento'
  const min = Math.min(Math.ceil(left / 60000), 24 * 60)
  return `próxima em cerca de ${min < 60 ? `${min} min` : `${Math.round(min / 60)} h`}`
}

/**
 * "dados do banco atualizados há 14 h · próxima em cerca de 10 h" ou, se a hora
 * da leitura não veio, "consultado há 5 min".
 */
export function describeBankFreshness(
  snap: { fetchedAt: number; bankUpdatedAt?: number },
  now: number,
): string {
  if (snap.bankUpdatedAt === undefined) return `consultado ${formatUpdatedAgo(snap.fetchedAt, now)}`
  return `dados do banco atualizados ${formatUpdatedAgo(snap.bankUpdatedAt, now)} · ${describeNextBankRead(snap.bankUpdatedAt, now)}`
}
