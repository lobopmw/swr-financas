// Projeção de parcelas futuras do cartão (mesmo arquivo na web e no APK).
import type { CreditCardItem } from '../types/finance'
import { shiftMonthKey } from '../utils/format'

export interface InstallmentInfo {
  current: number
  total: number
  label: string
  remaining: number
}

export interface FutureInstallmentMonth {
  monthKey: string
  total: number
  count: number
  finishingCount: number
}

export interface FutureInstallmentsSummary {
  ongoingCount: number
  finishingThisMonthCount: number
  finishingThisMonthTotal: number
  totalFutureCommitted: number
  nextMonthKey: string
  nextMonthTotal: number
  nextMonthCount: number
  maxMonthTotal: number
  months: FutureInstallmentMonth[]
}

const round = (n: number) => Math.round(n * 100) / 100

export function detectInstallment(
  item: Pick<CreditCardItem, 'installment' | 'description'>,
): InstallmentInfo | null {
  const source = `${item.installment ?? ''} ${item.description}`
  // Detecta padrões como "02/06", "2/10", "PARC 03/12", "03 DE 06"
  const match =
    source.match(/(?:parc(?:ela)?\.?\s*)?(\d{1,2})\s*\/\s*(\d{1,2})\b/i) ??
    source.match(/(\d{1,2})\s+de\s+(\d{1,2})\b/i)

  if (!match) return null
  const current = Number(match[1])
  const total = Number(match[2])
  // Evita confundir datas como 12/11 (total entre 2 e 48, current <= total)
  if (
    !Number.isInteger(current) ||
    !Number.isInteger(total) ||
    total < 2 ||
    total > 48 ||
    current < 1 ||
    current > total
  ) {
    return null
  }
  return {
    current,
    total,
    label: `${String(current).padStart(2, '0')}/${String(total).padStart(2, '0')}`,
    remaining: total - current,
  }
}

/**
 * A partir das compras parceladas da fatura de `monthKey`, projeta quanto já está
 * comprometido em parcelas nos próximos meses (até `maxMonths` meses à frente).
 */
export function projectFutureInstallments(
  monthKey: string,
  items: CreditCardItem[],
  maxMonths = 12,
): FutureInstallmentsSummary {
  let ongoingCount = 0
  let finishingThisMonthCount = 0
  let finishingThisMonthTotal = 0
  let totalFutureCommitted = 0
  let maxRemaining = 0

  const parsed: Array<{ amount: number; remaining: number }> = []

  for (const item of items) {
    const info = detectInstallment(item)
    if (!info) continue
    if (info.remaining === 0) {
      finishingThisMonthCount += 1
      finishingThisMonthTotal += item.amount
    } else {
      ongoingCount += 1
      totalFutureCommitted += item.amount * info.remaining
      if (info.remaining > maxRemaining) maxRemaining = info.remaining
      parsed.push({ amount: item.amount, remaining: info.remaining })
    }
  }

  const horizon = Math.min(maxRemaining, maxMonths)
  const months: FutureInstallmentMonth[] = []
  let maxMonthTotal = 0

  for (let offset = 1; offset <= horizon; offset++) {
    let total = 0
    let count = 0
    let finishingCount = 0
    for (const p of parsed) {
      if (p.remaining >= offset) {
        total += p.amount
        count += 1
        if (p.remaining === offset) finishingCount += 1
      }
    }
    const rounded = round(total)
    if (rounded > maxMonthTotal) maxMonthTotal = rounded
    months.push({
      monthKey: shiftMonthKey(monthKey, offset),
      total: rounded,
      count,
      finishingCount,
    })
  }

  const nextMonthKey = shiftMonthKey(monthKey, 1)
  const first = months[0]

  return {
    ongoingCount,
    finishingThisMonthCount,
    finishingThisMonthTotal: round(finishingThisMonthTotal),
    totalFutureCommitted: round(totalFutureCommitted),
    nextMonthKey,
    nextMonthTotal: first?.total ?? 0,
    nextMonthCount: first?.count ?? 0,
    maxMonthTotal,
    months,
  }
}
