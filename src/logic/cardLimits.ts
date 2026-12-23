/**
 * Limite do cartão de crédito vindo do banco (Open Finance).
 *
 * - Lista cartão por cartão e nunca soma: dois cartões podem dividir o mesmo
 *   limite.
 * - Valor que o banco não mandou fica null (não é zero) e nada é calculado a
 *   partir dele.
 * - Fica guardado só neste aparelho (não vai para a nuvem).
 *
 * Lógica pura, arquivo idêntico no web (swr-financas) e no APK
 * (swr-financas-mobile): ao mudar um, copie para o outro.
 */

export interface LimitAccountLike {
  id?: string
  type?: string
  subtype?: string
  name?: string
  number?: string
  currencyCode?: string
  creditLimit?: unknown
  availableCreditLimit?: unknown
}

export interface CardLimit {
  id: string
  name: string
  /** Últimos 4 dígitos ('' quando o banco não informa). */
  lastDigits: string
  /** Limite total (null: o banco não informou). */
  total: number | null
  /** Limite disponível agora (null: o banco não informou). */
  available: number | null
}

export interface CardLimitsSnapshot {
  /** Cartões com pelo menos um dos dois valores (pode ser vazio). */
  cards: CardLimit[]
  /** Quantos cartões o banco devolveu, com ou sem limite. */
  found: number
  /** Quando o app buscou os limites (ms). */
  fetchedAt: number
}

export interface CardLimitUsage {
  /** total - disponível, nunca negativo. */
  used: number
  /** 0 a 100, para a barra e o texto. */
  pct: number
}

const round2 = (v: number) => Math.round(v * 100) / 100

function toAmount(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? round2(v) : null
}

/** Cartão de crédito em real (conta corrente, poupança e outra moeda ficam de fora). */
export function isLimitCard(a: LimitAccountLike): boolean {
  if (a.type !== 'CREDIT' && a.subtype !== 'CREDIT_CARD') return false
  return !a.currencyCode || a.currencyCode === 'BRL'
}

/**
 * Limites dos cartões que o banco devolveu. Cartão sem nenhum dos dois valores
 * fica fora de `cards`, mas conta em `found`: assim a tela explica por que não há
 * limite, e o app sabe que já perguntou ao banco.
 */
export function summarizeCardLimits(
  accounts: LimitAccountLike[],
  fetchedAt: number,
): CardLimitsSnapshot {
  const cards: CardLimit[] = []
  let found = 0
  for (const a of accounts) {
    if (!isLimitCard(a)) continue
    found++
    const total = toAmount(a.creditLimit)
    const available = toAmount(a.availableCreditLimit)
    if (total === null && available === null) continue
    cards.push({
      id: String(a.id ?? ''),
      name: String(a.name || 'Cartão de crédito'),
      lastDigits: String(a.number ?? '')
        .replace(/\D/g, '')
        .slice(-4),
      total,
      available,
    })
  }
  return { cards, found, fetchedAt }
}

/**
 * Quanto do limite está usado. null quando falta o total ou o disponível, ou
 * quando o total não é positivo (não há do que tirar a porcentagem).
 */
export function cardLimitUsage(
  card: Pick<CardLimit, 'total' | 'available'>,
): CardLimitUsage | null {
  if (card.total === null || card.available === null || card.total <= 0) return null
  const used = Math.max(0, round2(card.total - card.available))
  return { used, pct: Math.min(100, Math.round((used / card.total) * 100)) }
}

/** Lê os limites guardados com tolerância a dado velho/corrompido. */
export function parseCardLimitsSnapshot(raw: string | null): CardLimitsSnapshot | null {
  if (!raw) return null
  try {
    const data = JSON.parse(raw) as Partial<CardLimitsSnapshot> | null
    if (!data || typeof data.fetchedAt !== 'number' || !Number.isFinite(data.fetchedAt)) return null
    if (!Array.isArray(data.cards)) return null
    const cards: CardLimit[] = []
    for (const c of data.cards as (Partial<CardLimit> | null)[]) {
      if (!c || typeof c.name !== 'string') continue
      const total = toAmount(c.total)
      const available = toAmount(c.available)
      if (total === null && available === null) continue
      cards.push({
        id: String(c.id ?? ''),
        name: c.name,
        lastDigits: String(c.lastDigits ?? ''),
        total,
        available,
      })
    }
    const found = typeof data.found === 'number' ? Math.max(data.found, cards.length) : cards.length
    return { cards, found, fetchedAt: data.fetchedAt }
  } catch {
    return null
  }
}

/**
 * Identifica o cartão na lista de ocultos. Usa nome e final, que não mudam ao
 * reconectar o banco (o id muda); sem o final, usa o id.
 */
export function cardKey(card: Pick<CardLimit, 'id' | 'name' | 'lastDigits'>): string {
  return card.lastDigits ? `${card.name}|${card.lastDigits}` : card.id || card.name
}

/** Separa os cartões que aparecem dos que a pessoa ocultou. */
export function splitHiddenCards(
  cards: CardLimit[],
  hiddenKeys: readonly string[],
): { visible: CardLimit[]; hidden: CardLimit[] } {
  const keys = new Set(hiddenKeys)
  return {
    visible: cards.filter((c) => !keys.has(cardKey(c))),
    hidden: cards.filter((c) => keys.has(cardKey(c))),
  }
}

/** Lê a lista de cartões ocultos com tolerância a dado corrompido. */
export function parseHiddenCards(raw: string | null): string[] {
  if (!raw) return []
  try {
    const data: unknown = JSON.parse(raw)
    return Array.isArray(data) ? data.filter((k): k is string => typeof k === 'string') : []
  } catch {
    return []
  }
}
