// Explicação e recomendação por IA para o simulador de quitação de dívidas.
// A IA NÃO faz cálculos: recebe apenas os resultados já calculados em código (sem dados sensíveis).
import type { DebtComparisonResult, DebtStrategyId } from '../logic/debtPayoff'
import { DEBT_TYPE_LABELS, formatBpsPercent } from '../logic/debtPayoff'
import { fromCents } from '../logic/hiddenExpenses'
import { GEMINI_MODEL, geminiErrorMessage } from './geminiService'
import { callGeminiProxy } from './supabaseService'

export interface DebtPayoffAiAdvice {
  recommendedStrategy: DebtStrategyId
  headline: string
  explanation: string
  brazilTips: string[]
}

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    recommendedStrategy: {
      type: 'STRING',
      enum: ['bola_de_neve', 'avalanche', 'hibrida'],
    },
    headline: { type: 'STRING' },
    explanation: { type: 'STRING' },
    brazilTips: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
  },
  required: ['recommendedStrategy', 'headline', 'explanation', 'brazilTips'],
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

export async function explainDebtStrategiesWithAi(
  comparison: DebtComparisonResult,
): Promise<DebtPayoffAiAdvice> {
  if (comparison.totalBalanceCents <= 0) {
    throw new Error('Cadastre ao menos uma dívida com saldo positivo para pedir recomendação.')
  }

  // Envia apenas resumo agregado e anônimo (sem nomes de terceiros, CPF ou número de conta)
  const summary = {
    saldoTotalReais: fromCents(comparison.totalBalanceCents),
    orcamentoMensalReais: fromCents(comparison.totalMonthlyBudgetCents),
    valorExtraMensalReais: fromCents(comparison.extraMonthlyCents),
    possuiDividaEmergencialRotativoOuCheque: comparison.hasEmergencyDebt,
    economiaMaximaDeJurosReais: fromCents(comparison.interestSavedVsWorstCents),
    melhorEmJuros: comparison.bestByInterest,
    estrategias: (['bola_de_neve', 'avalanche', 'hibrida'] as DebtStrategyId[]).map((id) => {
      const s = comparison.strategies[id]
      return {
        id,
        titulo: s.title,
        meses: s.monthsToPayoff,
        mesQuitacao: s.payoffMonthKey,
        travadaSemAmortizar: s.stalled,
        jurosTotaisReais: fromCents(s.totalInterestCents),
        totalPagoReais: fromCents(s.totalPaidCents),
        ordemTipos: s.order.map((o) => ({
          tipo: DEBT_TYPE_LABELS[o.type],
          saldoReais: fromCents(o.initialBalanceCents),
          taxaMensal: formatBpsPercent(o.monthlyRateBps),
          cetAnual: o.cetAnnualBps ? formatBpsPercent(o.cetAnnualBps) : null,
          quitaNoMes: o.paidOffMonthIndex,
        })),
      }
    }),
  }

  const prompt = [
    'Você é um educador financeiro brasileiro explicando o resultado de uma simulação de quitação de dívidas.',
    'IMPORTANTE: todos os cálculos já foram feitos pelo sistema abaixo. NÃO recalcule nem invente números; use apenas os valores fornecidos.',
    'Escolha `recommendedStrategy` entre "bola_de_neve", "avalanche" ou "hibrida" considerando economia de juros, prazo e aderência psicológica.',
    '`headline`: 1 frase curta resumindo a recomendação.',
    '`explanation`: 2 a 3 frases claras explicando por que essa estratégia faz mais sentido neste caso.',
    '`brazilTips`: até 3 dicas práticas no contexto brasileiro (ex.: sair imediatamente de rotativo/cheque especial, negociar CET, portabilidade de crédito, Desenrola/feirões se aplicável).',
    '',
    JSON.stringify(summary),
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
    throw new Error(await geminiErrorMessage(resp, 'Falha ao consultar a IA'))
  }

  const data = await resp.json()
  const raw: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text
  if (!raw) throw new Error('A IA não retornou uma explicação legível.')

  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>
  } catch {
    throw new Error('Resposta da IA veio fora do formato JSON esperado. Tente novamente.')
  }

  const validStrategies = new Set<DebtStrategyId>(['bola_de_neve', 'avalanche', 'hibrida'])
  const recommendedStrategy = validStrategies.has(parsed.recommendedStrategy as DebtStrategyId)
    ? (parsed.recommendedStrategy as DebtStrategyId)
    : comparison.bestByInterest

  return {
    recommendedStrategy,
    headline: String(parsed.headline ?? '').trim() || 'Recomendação baseada na sua simulação.',
    explanation: String(parsed.explanation ?? '').trim(),
    brazilTips: Array.isArray(parsed.brazilTips)
      ? parsed.brazilTips.map((t) => String(t).trim()).filter(Boolean).slice(0, 3)
      : [],
  }
}
