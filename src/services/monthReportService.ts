// "Explicar meu mês": compara o mês aberto com os 3 anteriores e pede à IA
// (Gemini, pela mesma Edge Function do assistente) pontos de atenção e sugestões.
// Uma chamada por clique; nada roda sozinho.
import type { Category, CreditCardItem, Transaction } from '../types/finance'
import { computeBudgets } from '../logic/budget'
import { GEMINI_MODEL, geminiErrorMessage } from './geminiService'
import { callGeminiProxy } from './supabaseService'
import { getTransactionMonthKey, shiftMonthKey } from '../utils/format'

export interface MonthReport {
  resumo: string
  destaques: string[]
  atencao: string[]
  sugestoes: string[]
}

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    resumo: { type: 'STRING' },
    destaques: { type: 'ARRAY', items: { type: 'STRING' } },
    atencao: { type: 'ARRAY', items: { type: 'STRING' } },
    sugestoes: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['resumo', 'destaques', 'atencao', 'sugestoes'],
}

const r2 = (n: number) => Math.round(n * 100) / 100

function monthFigures(
  monthKey: string,
  transactions: Transaction[],
  cardItems: CreditCardItem[],
  catName: Map<string, string>,
) {
  const list = transactions.filter((t) => getTransactionMonthKey(t) === monthKey)
  const items = cardItems.filter((it) => it.monthKey === monthKey)
  const byCat = new Map<string, number>()
  for (const t of list) if (t.type === 'expense' && !t.isCreditCard) byCat.set(t.categoryId, (byCat.get(t.categoryId) ?? 0) + t.amount)
  for (const it of items) byCat.set(it.categoryId, (byCat.get(it.categoryId) ?? 0) + it.amount)
  const income = list.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0)
  const expense = list.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
  const pending = list.filter((t) => t.type === 'expense' && t.status !== 'paid')
  return {
    mes: monthKey,
    ganhos: r2(income),
    gastos: r2(expense),
    saldo: r2(income - expense),
    contas_a_pagar: pending.length,
    valor_a_pagar: r2(pending.reduce((s, t) => s + t.amount - (t.paidAmount ?? 0), 0)),
    fatura_cartao: r2(list.filter((t) => t.isCreditCard).reduce((s, t) => s + t.amount, 0)),
    gastos_por_categoria: Object.fromEntries(
      [...byCat.entries()].sort((a, b) => b[1] - a[1]).map(([id, v]) => [catName.get(id) ?? 'Outros', r2(v)]),
    ),
  }
}

export async function explainMonth(
  monthKey: string,
  transactions: Transaction[],
  cardItems: CreditCardItem[],
  categories: Category[],
): Promise<MonthReport> {
  const catName = new Map(categories.map((c) => [c.id, c.name]))
  const months = [0, 1, 2, 3].map((d) => monthFigures(shiftMonthKey(monthKey, -d), transactions, cardItems, catName))
  const current = transactions.filter((t) => getTransactionMonthKey(t) === monthKey)
  const budgets = computeBudgets(
    current,
    categories,
    cardItems.filter((it) => it.monthKey === monthKey),
  ).map((b) => ({ categoria: b.category.name, limite: b.limit, previsto: b.committed, uso_pct: Math.round(b.usedPct) }))

  const prompt = [
    'Você é um consultor de finanças pessoais de uma família brasileira. Escreva em português do Brasil, simples e direto, sem jargão.',
    `Hoje é ${new Date().toISOString().slice(0, 10)}. O mês analisado é ${monthKey}; os outros são os 3 meses anteriores, para comparar.`,
    'Use só os números abaixo. Não invente valores. Cite valores em reais (R$ 1.234,56) quando ajudar.',
    'resumo: 2 ou 3 frases sobre como está o mês. destaques: até 4 comparações relevantes com os meses anteriores (o que subiu ou caiu e quanto).',
    'atencao: até 4 pontos de atenção (contas a pagar, orçamentos estourando, categoria fora do padrão). sugestoes: até 4 ações práticas para este mês.',
    'Se um mês anterior estiver zerado, considere que não havia dados e não compare com ele.',
    '',
    `MESES: ${JSON.stringify(months)}`,
    `ORÇAMENTOS DO MÊS: ${JSON.stringify(budgets)}`,
  ].join('\n')

  const resp = await callGeminiProxy({
    model: GEMINI_MODEL,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.3, responseMimeType: 'application/json', responseSchema: SCHEMA },
  })
  if (!resp.ok) throw new Error(await geminiErrorMessage(resp, 'Falha ao gerar o relatório'))
  const data = await resp.json()
  const raw: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text
  if (!raw) throw new Error('A IA não retornou o relatório.')
  const p = JSON.parse(raw) as Partial<MonthReport>
  const list = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean).slice(0, 4) : [])
  return { resumo: String(p.resumo ?? ''), destaques: list(p.destaques), atencao: list(p.atencao), sugestoes: list(p.sugestoes) }
}
