// Análise por IA dos achados determinísticos de "Gastos Ocultos".
// Envia apenas dados agregados e mascarados; valida schema JSON e trata falhas/timeout.
import type { HiddenExpensesReport } from '../logic/hiddenExpenses'
import { fromCents, toCents } from '../logic/hiddenExpenses'
import { GEMINI_MODEL, geminiErrorMessage } from './geminiService'
import { callGeminiProxy } from './supabaseService'

export type CutDifficulty = 'facil' | 'media' | 'dificil'
export type QualityImpact = 'baixo' | 'medio' | 'alto'
export type CutPriority = 'alta' | 'media' | 'baixa'

export interface HiddenExpenseAiEvaluation {
  findingId: string
  savingsMonthlyCents: number
  difficulty: CutDifficulty
  qualityOfLifeImpact: QualityImpact
  priority: CutPriority
  tip: string
}

export interface Plan30DaysWeek {
  semana: number
  titulo: string
  acoes: string[]
  metaEconomiaCents: number
}

export interface HiddenExpensesAiAnalysis {
  resumo: string
  evaluations: HiddenExpenseAiEvaluation[]
  plan30Days: Plan30DaysWeek[]
  totalSavingsMonthlyCents: number
  totalSavingsAnnualCents: number
}

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    resumo: { type: 'STRING' },
    evaluations: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          findingId: { type: 'STRING' },
          savingsMonthlyReais: { type: 'NUMBER' },
          difficulty: { type: 'STRING', enum: ['facil', 'media', 'dificil'] },
          qualityOfLifeImpact: { type: 'STRING', enum: ['baixo', 'medio', 'alto'] },
          priority: { type: 'STRING', enum: ['alta', 'media', 'baixa'] },
          tip: { type: 'STRING' },
        },
        required: [
          'findingId',
          'savingsMonthlyReais',
          'difficulty',
          'qualityOfLifeImpact',
          'priority',
          'tip',
        ],
      },
    },
    plan30Days: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          semana: { type: 'INTEGER' },
          titulo: { type: 'STRING' },
          acoes: { type: 'ARRAY', items: { type: 'STRING' } },
          metaEconomiaReais: { type: 'NUMBER' },
        },
        required: ['semana', 'titulo', 'acoes', 'metaEconomiaReais'],
      },
    },
  },
  required: ['resumo', 'evaluations', 'plan30Days'],
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(
      () => reject(new Error('Tempo esgotado ao consultar a IA. Tente novamente em instantes.')),
      ms,
    )
    promise
      .then((val) => {
        window.clearTimeout(timer)
        resolve(val)
      })
      .catch((err) => {
        window.clearTimeout(timer)
        reject(err)
      })
  })
}

export async function analyzeHiddenExpensesWithAi(
  report: HiddenExpensesReport,
): Promise<HiddenExpensesAiAnalysis> {
  if (report.findings.length === 0) {
    throw new Error('Não há gastos ocultos detectados neste mês para analisar.')
  }

  // Envia SOMENTE dados agregados e já mascarados (máx. 25 itens para manter resposta rápida)
  const payloadItems = report.findings.slice(0, 25).map((f) => ({
    findingId: f.id,
    tipo: f.kind,
    categoria: f.categoryName,
    periodicidade: f.period,
    mensalReais: fromCents(f.monthlyCents),
    anualReais: fromCents(f.annualCents),
    resumo: f.maskedSummary,
  }))

  const prompt = [
    'Você é um consultor de organização financeira para famílias brasileiras. Responda em português do Brasil, de forma prática e objetiva.',
    'Os itens abaixo foram detectados automaticamente em código (dados já agregados e mascarados). NÃO invente itens novos nem altere os findingId.',
    'Para CADA item em `evaluations`:',
    '- `savingsMonthlyReais`: quanto é realista economizar por mês em reais (entre 0 e o valor mensal do item). Para tarifas/duplicidades, normalmente 100% do valor.',
    '- `difficulty`: "facil", "media" ou "dificil" de cortar/renegociar.',
    '- `qualityOfLifeImpact`: "baixo", "medio" ou "alto" impacto na qualidade de vida da família.',
    '- `priority`: "alta", "media" ou "baixa" (tarifas/duplicidades e fácil corte com baixo impacto = "alta").',
    '- `tip`: 1 frase curta e prática sobre como reduzir ou cancelar.',
    'Em `plan30Days`: retorne exatamente 4 semanas (semana 1 a 4), cada uma com título curto, 2 a 3 ações práticas e `metaEconomiaReais`.',
    'Em `resumo`: 2 frases curtas destacando onde está o maior desperdício.',
    '',
    `ACHADOS (${payloadItems.length}):`,
    JSON.stringify(payloadItems),
  ].join('\n')

  const resp = await withTimeout(
    callGeminiProxy({
      model: GEMINI_MODEL,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
      },
    }),
    25_000,
  )

  if (!resp.ok) {
    throw new Error(await geminiErrorMessage(resp, 'Falha ao analisar gastos ocultos'))
  }

  const data = await resp.json()
  const raw: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text
  if (!raw) throw new Error('A IA não retornou uma análise legível.')

  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>
  } catch {
    throw new Error('Resposta da IA veio fora do formato JSON esperado. Tente novamente.')
  }

  const findingById = new Map(report.findings.map((f) => [f.id, f]))
  const validDiff = new Set<CutDifficulty>(['facil', 'media', 'dificil'])
  const validImpact = new Set<QualityImpact>(['baixo', 'medio', 'alto'])
  const validPrio = new Set<CutPriority>(['alta', 'media', 'baixa'])

  const evaluations: HiddenExpenseAiEvaluation[] = []
  const seenIds = new Set<string>()
  const rawEvals = Array.isArray(parsed.evaluations) ? parsed.evaluations : []

  for (const item of rawEvals as Array<Record<string, unknown>>) {
    const id = String(item.findingId ?? '')
    const match = findingById.get(id)
    if (!match || seenIds.has(id)) continue
    seenIds.add(id)

    const rawReais = typeof item.savingsMonthlyReais === 'number' ? item.savingsMonthlyReais : 0
    const clampedCents = Math.max(0, Math.min(match.monthlyCents, toCents(rawReais)))
    const difficulty = validDiff.has(item.difficulty as CutDifficulty)
      ? (item.difficulty as CutDifficulty)
      : 'media'
    const qualityOfLifeImpact = validImpact.has(item.qualityOfLifeImpact as QualityImpact)
      ? (item.qualityOfLifeImpact as QualityImpact)
      : 'baixo'
    const priority = validPrio.has(item.priority as CutPriority)
      ? (item.priority as CutPriority)
      : 'media'

    evaluations.push({
      findingId: id,
      savingsMonthlyCents: clampedCents,
      difficulty,
      qualityOfLifeImpact,
      priority,
      tip: String(item.tip ?? '').trim() || 'Revise se este gasto ainda é necessário.',
    })
  }

  const rawPlan = Array.isArray(parsed.plan30Days) ? parsed.plan30Days : []
  const plan30Days: Plan30DaysWeek[] = rawPlan
    .slice(0, 4)
    .map((w: Record<string, unknown>, idx: number) => ({
      semana: typeof w.semana === 'number' && w.semana >= 1 ? Math.round(w.semana) : idx + 1,
      titulo: String(w.titulo ?? `Semana ${idx + 1}`).trim(),
      acoes: Array.isArray(w.acoes)
        ? w.acoes.map((a) => String(a).trim()).filter(Boolean).slice(0, 4)
        : [],
      metaEconomiaCents: Math.max(
        0,
        toCents(typeof w.metaEconomiaReais === 'number' ? w.metaEconomiaReais : 0),
      ),
    }))

  const totalSavingsMonthlyCents = evaluations.reduce((s, e) => s + e.savingsMonthlyCents, 0)
  const totalSavingsAnnualCents = totalSavingsMonthlyCents * 12

  return {
    resumo: String(parsed.resumo ?? '').trim(),
    evaluations,
    plan30Days,
    totalSavingsMonthlyCents,
    totalSavingsAnnualCents,
  }
}
