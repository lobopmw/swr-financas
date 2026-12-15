// Detecção determinística de "Gastos que escapam" (assinaturas, duplicidades,
// tarifas/encargos e altas fora do padrão por categoria).
// Toda aritmética monetária usa centavos inteiros (nunca float).
import type { Category, CreditCardItem, Transaction } from '../types/finance'

export type HiddenExpenseKind = 'subscription' | 'duplicate' | 'fee' | 'category_spike'
export type RecurrencePeriod = 'monthly' | 'annual' | 'one_off'

export interface HiddenExpenseFinding {
  id: string
  kind: HiddenExpenseKind
  label: string
  categoryId: string
  categoryName: string
  period: RecurrencePeriod
  /** Valor mensal estimado em centavos inteiros. */
  monthlyCents: number
  /** Valor anual estimado em centavos inteiros. */
  annualCents: number
  occurrences: number
  /** Detalhe legível para a UI (sem dados sensíveis). */
  detail: string
  /** Resumo mascarado e agregado seguro para envio à IA. */
  maskedSummary: string
}

export interface HiddenExpensesReport {
  monthKey: string
  findings: HiddenExpenseFinding[]
  subscriptionsMonthlyCents: number
  subscriptionsAnnualCents: number
  feesMonthlyCents: number
  duplicatesMonthlyCents: number
  spikesExtraMonthlyCents: number
  totalEstimatedMonthlyCents: number
  totalEstimatedAnnualCents: number
}

interface NormalizedEntry {
  id: string
  description: string
  normMerchant: string
  categoryId: string
  date: string // YYYY-MM-DD
  monthKey: string // YYYY-MM
  cents: number
  source: 'panel' | 'card'
}

export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) return 0
  return Math.round(amount * 100)
}

export function fromCents(cents: number): number {
  return cents / 100
}

/** Remove CPF, CNPJ, sequências longas de conta/cartão e códigos sensíveis. */
export function maskSensitiveText(raw: string): string {
  return raw
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[CPF]')
    .replace(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, '[CNPJ]')
    .replace(/\b\d{6,}\b/g, '[NUM]')
    .replace(/\s+/g, ' ')
    .trim()
}

export function normalizeMerchant(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/parc(?:ela)?\.?\s*\d{1,2}\s*\/\s*\d{1,2}/g, '')
    .replace(/\b\d{1,2}\s*\/\s*\d{1,2}\b/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(palmas|sao paulo|rio de janeiro|brasilia|osasco|goiania|to|sp|rj|br)\b/g, ' ')
    .replace(/\b\d+\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const FEE_PATTERN =
  /\b(iof|juros|multa|encargos?|rotativo|tarifa|anuidade|pagamentocontas|taxa\s+banc|manutencao\s+conta|pacote\s+servicos)\b/i

const KNOWN_SUBSCRIPTION_PATTERN =
  /\b(spotify|netflix|prime|amazon\s*prime|disney|globoplay|hbo|max|icloud|apple\.com|google\s*(one|cloud|storage)|youtube|claude|anthropic|openai|chatgpt|chatgpt|smart\s*fit|rush\s*academia|academia|wellhub|gympass|cartao\s+de\s+todos|qconcursos|gran\s+educacao|claro|vivo|tim|oi|sky|starlink|canva|adobe|microsoft\s*365|dropbox|meli\+)\b/i

const ANNUAL_HINT_PATTERN = /\b(anual|annual|anuidade|12\s*meses|yearly)\b/i

function parseIsoDay(iso: string): number | null {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return null
  return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000)
}

function shiftMonth(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + delta, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

function getTxMonthKey(t: Transaction): string {
  if (t.budgetMonth && /^\d{4}-\d{2}$/.test(t.budgetMonth)) return t.budgetMonth
  return t.date.slice(0, 7)
}

function isSimilarCents(a: number, b: number): boolean {
  const diff = Math.abs(a - b)
  const maxVal = Math.max(a, b)
  if (diff <= 500) return true // até R$ 5,00 de variação
  return maxVal > 0 && diff * 100 <= maxVal * 15 // até 15%
}

function buildEntries(transactions: Transaction[], cardItems: CreditCardItem[]): NormalizedEntry[] {
  const entries: NormalizedEntry[] = []

  for (const t of transactions) {
    if (t.type !== 'expense' || t.isCreditCard) continue
    const cents = toCents(t.amount)
    if (cents <= 0) continue
    entries.push({
      id: t.id,
      description: maskSensitiveText(t.description),
      normMerchant: normalizeMerchant(t.description),
      categoryId: t.categoryId,
      date: t.date,
      monthKey: getTxMonthKey(t),
      cents,
      source: 'panel',
    })
  }

  for (const it of cardItems) {
    const cents = toCents(it.amount)
    if (cents <= 0) continue
    entries.push({
      id: it.id,
      description: maskSensitiveText(it.description),
      normMerchant: normalizeMerchant(it.description),
      categoryId: it.categoryId,
      date: it.date,
      monthKey: it.monthKey,
      cents,
      source: 'card',
    })
  }

  return entries
}

export function detectHiddenExpenses(
  monthKey: string,
  transactions: Transaction[],
  cardItems: CreditCardItem[],
  categories: Category[],
): HiddenExpensesReport {
  const catMap = new Map(categories.map((c) => [c.id, c.name]))
  const catName = (id: string) => catMap.get(id) ?? 'Outros'

  const entries = buildEntries(transactions, cardItems)
  const monthEntries = entries.filter((e) => e.monthKey === monthKey)
  const findings: HiddenExpenseFinding[] = []

  // 1) Tarifas, IOF, juros e encargos bancários no mês
  const feeEntries = monthEntries.filter((e) => FEE_PATTERN.test(e.description))
  const feeGroups = new Map<string, NormalizedEntry[]>()
  for (const e of feeEntries) {
    const key = e.normMerchant || 'tarifa'
    const list = feeGroups.get(key) ?? []
    list.push(e)
    feeGroups.set(key, list)
  }
  for (const [key, group] of feeGroups.entries()) {
    const monthlyCents = group.reduce((s, e) => s + e.cents, 0)
    const annualCents = monthlyCents * 12
    const sample = group[0]
    findings.push({
      id: `fee-${key}`,
      kind: 'fee',
      label: sample.description,
      categoryId: sample.categoryId,
      categoryName: catName(sample.categoryId),
      period: 'monthly',
      monthlyCents,
      annualCents,
      occurrences: group.length,
      detail: `${group.length} cobrança(s) de tarifa/encargo em ${monthKey}`,
      maskedSummary: `Tarifa/encargo "${sample.description}" (${group.length}x no mês)`,
    })
  }

  // 2) Possíveis duplicidades no mês (mesmo valor em centavos, mesmo estabelecimento, até 3 dias)
  const dupBuckets = new Map<string, NormalizedEntry[]>()
  for (const e of monthEntries) {
    if (!e.normMerchant || FEE_PATTERN.test(e.description)) continue
    const key = `${e.source}|${e.normMerchant}|${e.cents}`
    const list = dupBuckets.get(key) ?? []
    list.push(e)
    dupBuckets.set(key, list)
  }
  for (const [key, group] of dupBuckets.entries()) {
    if (group.length < 2) continue
    const sorted = [...group].sort((a, b) => a.date.localeCompare(b.date))
    let duplicateCount = 0
    for (let i = 1; i < sorted.length; i++) {
      const prevDay = parseIsoDay(sorted[i - 1].date)
      const curDay = parseIsoDay(sorted[i].date)
      if (prevDay !== null && curDay !== null && Math.abs(curDay - prevDay) <= 3) {
        duplicateCount += 1
      }
    }
    if (duplicateCount > 0) {
      const sample = sorted[0]
      const extraCents = sample.cents * duplicateCount
      findings.push({
        id: `dup-${key}`,
        kind: 'duplicate',
        label: sample.description,
        categoryId: sample.categoryId,
        categoryName: catName(sample.categoryId),
        period: 'one_off',
        monthlyCents: extraCents,
        annualCents: extraCents,
        occurrences: duplicateCount + 1,
        detail: `${duplicateCount + 1} lançamentos idênticos em até 3 dias (${sample.source === 'card' ? 'cartão' : 'painel'})`,
        maskedSummary: `Possível duplicidade "${sample.description}" (${duplicateCount + 1}x no mesmo valor em até 3 dias)`,
      })
    }
  }

  // 3) Assinaturas e cobranças recorrentes (mensal ou anual)
  const byMerchant = new Map<string, NormalizedEntry[]>()
  for (const e of entries) {
    if (!e.normMerchant || FEE_PATTERN.test(e.description)) continue
    const list = byMerchant.get(e.normMerchant) ?? []
    list.push(e)
    byMerchant.set(e.normMerchant, list)
  }

  for (const [merchantKey, group] of byMerchant.entries()) {
    const distinctMonths = [...new Set(group.map((e) => e.monthKey))].sort()
    const inCurrentMonth = group.filter((e) => e.monthKey === monthKey)
    const isKnownSub = group.some((e) => KNOWN_SUBSCRIPTION_PATTERN.test(e.description))

    // Recorrência mensal: aparece em >= 2 meses distintos com valor parecido
    let isRecurringMonthly = false
    if (distinctMonths.length >= 2) {
      const monthTotals = distinctMonths.map((mk) =>
        group.filter((e) => e.monthKey === mk).reduce((s, e) => s + e.cents, 0),
      )
      const ref = monthTotals[monthTotals.length - 1]
      const similarMonths = monthTotals.filter((c) => isSimilarCents(c, ref)).length
      if (similarMonths >= 2) {
        isRecurringMonthly = true
      }
    }

    // Assinatura conhecida presente no mês atual mesmo com 1 mês de histórico
    if (!isRecurringMonthly && !(isKnownSub && inCurrentMonth.length > 0)) continue

    const sample = inCurrentMonth[0] ?? group[group.length - 1]
    const isAnnual = ANNUAL_HINT_PATTERN.test(sample.description)

    const baseCents =
      inCurrentMonth.length > 0
        ? inCurrentMonth.reduce((s, e) => s + e.cents, 0)
        : Math.round(group.reduce((s, e) => s + e.cents, 0) / distinctMonths.length)

    const monthlyCents = isAnnual ? Math.round(baseCents / 12) : baseCents
    const annualCents = isAnnual ? baseCents : baseCents * 12

    findings.push({
      id: `sub-${merchantKey}`,
      kind: 'subscription',
      label: sample.description,
      categoryId: sample.categoryId,
      categoryName: catName(sample.categoryId),
      period: isAnnual ? 'annual' : 'monthly',
      monthlyCents,
      annualCents,
      occurrences: distinctMonths.length,
      detail: isAnnual
        ? 'Cobrança anual recorrente detectada'
        : distinctMonths.length >= 2
          ? `Recorrente em ${distinctMonths.length} meses com valor semelhante`
          : 'Assinatura/serviço recorrente identificado na fatura',
      maskedSummary: `Assinatura/recorrente "${sample.description}" (${isAnnual ? 'anual' : 'mensal'}, ${distinctMonths.length} mês/meses no histórico)`,
    })
  }

  // 4) Categorias que subiram em relação à média dos meses anteriores (até 6 meses atrás)
  const prevMonthKeys = [1, 2, 3, 4, 5, 6].map((d) => shiftMonth(monthKey, -d))
  const activePrevMonths = prevMonthKeys.filter((mk) => entries.some((e) => e.monthKey === mk))

  if (activePrevMonths.length >= 1) {
    const curByCat = new Map<string, number>()
    for (const e of monthEntries) {
      curByCat.set(e.categoryId, (curByCat.get(e.categoryId) ?? 0) + e.cents)
    }

    for (const [catId, curCents] of curByCat.entries()) {
      let histSum = 0
      let histMonthsWithSpend = 0
      for (const mk of activePrevMonths) {
        const mSum = entries
          .filter((e) => e.monthKey === mk && e.categoryId === catId)
          .reduce((s, e) => s + e.cents, 0)
        if (mSum > 0) {
          histSum += mSum
          histMonthsWithSpend += 1
        }
      }
      if (histMonthsWithSpend === 0) continue
      const avgCents = Math.round(histSum / histMonthsWithSpend)
      const diffCents = curCents - avgCents
      // Sinaliza se subiu >= 20% E >= R$ 50,00 (5000 centavos)
      if (diffCents >= 5000 && diffCents * 100 >= avgCents * 20) {
        const pct = Math.round((diffCents * 100) / avgCents)
        const name = catName(catId)
        findings.push({
          id: `spike-${catId}`,
          kind: 'category_spike',
          label: `${name} (+${pct}% vs média)`,
          categoryId: catId,
          categoryName: name,
          period: 'monthly',
          monthlyCents: diffCents,
          annualCents: diffCents * 12,
          occurrences: histMonthsWithSpend + 1,
          detail: `Gasto acima da média anterior de ${histMonthsWithSpend} mês(es)`,
          maskedSummary: `Categoria "${name}" subiu ${pct}% acima da média dos últimos ${histMonthsWithSpend} mês(es)`,
        })
      }
    }
  }

  // Ordena por maior impacto mensal
  findings.sort((a, b) => b.monthlyCents - a.monthlyCents)

  const subscriptionsMonthlyCents = findings
    .filter((f) => f.kind === 'subscription')
    .reduce((s, f) => s + f.monthlyCents, 0)
  const subscriptionsAnnualCents = findings
    .filter((f) => f.kind === 'subscription')
    .reduce((s, f) => s + f.annualCents, 0)
  const feesMonthlyCents = findings
    .filter((f) => f.kind === 'fee')
    .reduce((s, f) => s + f.monthlyCents, 0)
  const duplicatesMonthlyCents = findings
    .filter((f) => f.kind === 'duplicate')
    .reduce((s, f) => s + f.monthlyCents, 0)
  const spikesExtraMonthlyCents = findings
    .filter((f) => f.kind === 'category_spike')
    .reduce((s, f) => s + f.monthlyCents, 0)

  const totalEstimatedMonthlyCents =
    subscriptionsMonthlyCents + feesMonthlyCents + duplicatesMonthlyCents + spikesExtraMonthlyCents
  const totalEstimatedAnnualCents =
    subscriptionsAnnualCents + feesMonthlyCents * 12 + duplicatesMonthlyCents + spikesExtraMonthlyCents * 12

  return {
    monthKey,
    findings,
    subscriptionsMonthlyCents,
    subscriptionsAnnualCents,
    feesMonthlyCents,
    duplicatesMonthlyCents,
    spikesExtraMonthlyCents,
    totalEstimatedMonthlyCents,
    totalEstimatedAnnualCents,
  }
}
