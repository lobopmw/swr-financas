import type { Category } from '../types/finance'
import { inferFinanceCategoryId, type ParsedImportItem } from './importParser'

import { callGeminiProxy, getStoredAuthSession } from './supabaseService'

// Chave antiga (versões anteriores guardavam no navegador). Só é lida para
// migrar para o servidor e depois apagada.
const LEGACY_GEMINI_API_KEY_STORAGE = 'swr_financas_gemini_api_key_v1'
export const GEMINI_MODEL = 'gemini-3.5-flash-lite'

export function takeLegacyGeminiApiKey(): string {
  try {
    return (localStorage.getItem(LEGACY_GEMINI_API_KEY_STORAGE) ?? '').trim()
  } catch {
    return ''
  }
}

export function clearLegacyGeminiApiKey(): void {
  try {
    localStorage.removeItem(LEGACY_GEMINI_API_KEY_STORAGE)
  } catch {
    // ignore
  }
}

/** A IA roda no servidor: basta ter uma sessão salva (o servidor confere se a conta está aprovada). */
export function isAiAvailable(): boolean {
  return Boolean(getStoredAuthSession())
}

/** Trata erros comuns vindos da Edge Function gemini-proxy. */
export async function geminiErrorMessage(resp: Response, prefix: string): Promise<string> {
  let detail = `Erro HTTP ${resp.status}`
  try {
    const err = await resp.json()
    if (err?.error?.message) detail = err.error.message
  } catch {
    // ignore
  }
  if (resp.status === 401) return 'Sessão expirada. Entre novamente para usar a IA.'
  if (resp.status === 403) return detail
  if (resp.status === 429) return 'Limite de uso da IA atingido. Aguarde um pouco e tente novamente.'
  return `${prefix}: ${detail}`
}

// Fotos de celular podem ter vários MB. Reduz para no máximo 2000 px no lado
// maior (JPEG 85%): continua legível para a IA e o envio fica bem menor.
const MAX_IMAGE_SIDE = 2000

async function shrinkImage(file: File): Promise<{ base64: string; mimeType: string } | null> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return null
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
    const commaIdx = dataUrl.indexOf(',')
    if (commaIdx < 0) return null
    return { base64: dataUrl.slice(commaIdx + 1), mimeType: 'image/jpeg' }
  } catch {
    return null
  }
}

async function fileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  const shrunk = await shrinkImage(file)
  if (shrunk) return shrunk
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.'))
    reader.onload = () => {
      const result = String(reader.result ?? '')
      const commaIdx = result.indexOf(',')
      const base64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : result
      resolve({ base64, mimeType: file.type || 'application/octet-stream' })
    }
    reader.readAsDataURL(file)
  })
}

async function callGemini(parts: unknown[], schema: unknown) {
  const resp = await callGeminiProxy({
    model: GEMINI_MODEL,
    contents: [{ parts }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: schema,
    },
  })

  if (!resp.ok) throw new Error(await geminiErrorMessage(resp, 'Falha na análise com IA'))

  const data = await resp.json()
  const rawText: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text
  if (!rawText) throw new Error('A IA não retornou dados legíveis deste documento.')
  return JSON.parse(rawText)
}

export interface StatementMeta {
  invoiceTotal: number | null
  dueDate: string | null // YYYY-MM-DD
  cardName: string | null
  cardBrand: string | null
  isOpenInvoice?: boolean
  bestPurchaseDay?: string | null // YYYY-MM-DD
  overdueAmount?: number | null
  singlePurchasesTotal?: number | null
  installmentPurchasesTotal?: number | null
  installmentInvoicesTotal?: number | null
  creditsAndPayments?: number | null // valor negativo se for crédito/pagamento
  nextInvoicesTotal?: number | null
}

export interface DocumentExtractionResult {
  items: ParsedImportItem[]
  statementMeta: StatementMeta | null
}

export async function extractTransactionsFromDocument(
  file: File,
  categories: Category[],
  forCreditCardStatement = false,
): Promise<DocumentExtractionResult> {
  const { base64, mimeType } = await fileToBase64(file)
  const filteredCats = categories.filter(
    (c) => c.active && (!forCreditCardStatement || (c.type === 'expense' && c.id !== 'exp-cartao')),
  )
  const catList = filteredCats
    .map((c) => `${c.id} (${c.name} - ${c.type === 'income' ? 'Ganho' : 'Despesa'})`)
    .join(', ')

  const prompt = [
    'Você é um assistente financeiro brasileiro especializado em ler extratos bancários, faturas de cartão de crédito, boletos e comprovantes.',
    'Analise o arquivo enviado (PDF ou imagem) e extraia os lançamentos financeiros.',
    forCreditCardStatement
      ? 'Este arquivo é uma FATURA DE CARTÃO DE CRÉDITO — pode ser uma FATURA FECHADA (PDF completo) ou uma PRÉVIA DE FATURA ABERTA (print/captura de tela do aplicativo do banco, ex: Banco do Brasil Ourocard, Nubank, Itaú). Extraia:\n(1) statementMeta com:\n  - isOpenInvoice: true se aparecer "Fatura aberta", "Parcial", ou se for captura de tela do app mostrando o bloco "Resumo da fatura" com apenas alguns lançamentos recentes; false se for PDF completo de fatura fechada;\n  - invoiceTotal: valor total oficial da fatura atual (em reais, número positivo);\n  - dueDate: data de vencimento oficial no formato YYYY-MM-DD;\n  - bestPurchaseDay: "Melhor dia de compra" no formato YYYY-MM-DD (se aparecer);\n  - cardName: nome do banco/cartão (ex: "Banco do Brasil");\n  - cardBrand: bandeira (ex: "VISA", "MASTERCARD"), se aparecer;\n  - overdueAmount: valor de "Fatura atrasada" / saldo anterior em aberto (positivo, se aparecer);\n  - singlePurchasesTotal: valor de "Compras à vista" (positivo, se aparecer);\n  - installmentPurchasesTotal: valor de "Compras parceladas" (positivo, se aparecer);\n  - installmentInvoicesTotal: valor de "Faturas parceladas" (positivo, se aparecer);\n  - creditsAndPayments: valor de "Créditos e pagamentos" (número negativo como -400.00 quando reduzir a fatura, se aparecer);\n  - nextInvoicesTotal: valor de "Próximas faturas" (positivo, se aparecer).\n(2) items SOMENTE com as compras e encargos individuais listados (valores positivos). Classifique cada item na categoria real do estabelecimento (ex: academia/farmácia -> Saúde, cinema/restaurante/doces -> Lazer, supermercado -> Mercado, posto/uber -> Transporte). NUNCA use a categoria Cartão de Crédito para compras individuais. Para compras parceladas (inclusive PAGTO. PARCEL PARC XX/YY), preencha installment no formato "NN/TT" (ex: "02/06", "04/05"); para compras à vista, deixe installment como null. PROIBIDO incluir em items linhas de resumo (Fatura atrasada, Compras à vista, Compras parceladas, Faturas parceladas, Próximas faturas, SALDO FATURA ANTERIOR, TOTAL DA FATURA) ou pagamentos/créditos (PGTO. CASH, PAGAMENTO FATURA, DEVOLUCAO JUROS, AJUSTE A CREDITO). Se o print mostrar apenas o resumo sem compras listadas, retorne items como lista vazia [].'
      : 'Se for um boleto único ou comprovante único, retorne 1 item com a data de vencimento (ou data do pagamento), valor e descrição clara.',
    'Ignore linhas de saldo anterior, total da fatura ou pagamento da fatura anterior dentro de items.',
    `Escolha o categoryId mais adequado entre: ${catList}.`,
    'Use date no formato YYYY-MM-DD, amount como número positivo em reais, type como "expense" ou "income", status como "pending" para boletos a vencer ou "paid" para comprovantes/extratos já pagos.',
  ].join('\n')

  const parsed = await callGemini(
    [
      { text: prompt },
      { inline_data: { mime_type: mimeType, data: base64 } },
    ],
    {
      type: 'OBJECT',
      properties: {
        statementMeta: {
          type: 'OBJECT',
          nullable: true,
          properties: {
            isOpenInvoice: {
              type: 'BOOLEAN',
              nullable: true,
              description:
                'true se aparecer "Fatura aberta" ou for print de aplicativo do banco com Resumo da fatura; false se for PDF completo de fatura fechada',
            },
            invoiceTotal: {
              type: 'NUMBER',
              nullable: true,
              description:
                'Valor total principal da fatura ("Fatura aberta", "Fatura atual" ou "Total da fatura"), em reais positivo, ex: 14759.17',
            },
            dueDate: {
              type: 'STRING',
              nullable: true,
              description:
                'Data de "Vencimento" convertida para YYYY-MM-DD (ex: 11/01/2027 -> "2027-01-11")',
            },
            bestPurchaseDay: {
              type: 'STRING',
              nullable: true,
              description:
                'Data de "Melhor dia de compra" convertida para YYYY-MM-DD (ex: 30/12/2026 -> "2026-12-30")',
            },
            cardName: {
              type: 'STRING',
              nullable: true,
              description: 'Nome do banco ou cartão (ex: "Banco do Brasil")',
            },
            cardBrand: {
              type: 'STRING',
              nullable: true,
              description: 'Bandeira do cartão (ex: "VISA", "MASTERCARD") ou null',
            },
            overdueAmount: {
              type: 'NUMBER',
              nullable: true,
              description: 'Valor da linha "Fatura atrasada" ou saldo anterior em aberto (positivo)',
            },
            singlePurchasesTotal: {
              type: 'NUMBER',
              nullable: true,
              description: 'Valor da linha "Compras à vista" (positivo)',
            },
            installmentPurchasesTotal: {
              type: 'NUMBER',
              nullable: true,
              description: 'Valor da linha "Compras parceladas" (positivo)',
            },
            installmentInvoicesTotal: {
              type: 'NUMBER',
              nullable: true,
              description: 'Valor da linha "Faturas parceladas" (positivo)',
            },
            creditsAndPayments: {
              type: 'NUMBER',
              nullable: true,
              description:
                'Valor da linha "Créditos e pagamentos" (número negativo quando houver sinal "-", ex: -400.00)',
            },
            nextInvoicesTotal: {
              type: 'NUMBER',
              nullable: true,
              description: 'Valor da linha "Próximas faturas" (positivo)',
            },
          },
          required: [
            'isOpenInvoice',
            'invoiceTotal',
            'dueDate',
            'bestPurchaseDay',
            'cardName',
            'cardBrand',
            'overdueAmount',
            'singlePurchasesTotal',
            'installmentPurchasesTotal',
            'installmentInvoicesTotal',
            'creditsAndPayments',
            'nextInvoicesTotal',
          ],
        },
        items: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              description: { type: 'STRING' },
              amount: { type: 'NUMBER' },
              date: { type: 'STRING' },
              type: { type: 'STRING', enum: ['expense', 'income'] },
              categoryId: { type: 'STRING' },
              status: { type: 'STRING', enum: ['paid', 'pending'] },
              installment: { type: 'STRING', nullable: true },
            },
            required: ['description', 'amount', 'date', 'type', 'categoryId', 'status'],
          },
        },
      },
      required: ['items'],
    },
  )

  const validCategoryIds = new Set(filteredCats.map((c) => c.id))
  const rawItems = Array.isArray(parsed?.items) ? parsed.items : []

  const IGNORED_CARD_LINE =
    /^(saldo\s+fatura\s+anterior|pgto\.?\s*cash|pagamento\s+(de\s+)?fatura|pagto\.?\s+fatura|devoluc[aã]o\s+juros|ajuste\s+a\s+cr[eé]dito|total\s+da\s+fatura|cr[eé]dito\s+em\s+fatura|estorno\s+de\s+juros)/i

  const items: ParsedImportItem[] = rawItems
    .filter((it: Partial<ParsedImportItem>) => {
      if (
        typeof it.description !== 'string' ||
        it.description.trim().length === 0 ||
        typeof it.amount !== 'number' ||
        !Number.isFinite(it.amount) ||
        it.amount <= 0
      ) {
        return false
      }
      if (forCreditCardStatement && IGNORED_CARD_LINE.test(it.description.trim())) {
        return false
      }
      return true
    })
    .map((it: ParsedImportItem, idx: number) => {
      const type = forCreditCardStatement ? 'expense' : it.type === 'income' ? 'income' : 'expense'
      const categoryId = validCategoryIds.has(it.categoryId)
        ? it.categoryId
        : inferFinanceCategoryId(it.description, type, filteredCats)
      const date = /^\d{4}-\d{2}-\d{2}$/.test(it.date)
        ? it.date
        : new Date().toISOString().slice(0, 10)

      const cleanInstallment =
        typeof it.installment === 'string' && /^\d{1,2}\s*\/\s*\d{1,2}$/.test(it.installment.trim())
          ? it.installment.trim().replace(/\s+/g, '')
          : undefined

      return {
        tempId: `ai-${idx}-${Date.now()}`,
        type,
        amount: Math.round(Math.abs(it.amount) * 100) / 100,
        description: it.description.trim(),
        date,
        categoryId,
        status: it.status === 'pending' ? 'pending' : 'paid',
        installment: cleanInstallment,
      }
    })

  const posNum = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null
  const signedNum = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) && v !== 0 ? Math.round(v * 100) / 100 : null
  const isoDate = (v: unknown): string | null =>
    typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null

  const rawMeta = parsed?.statementMeta
  let statementMeta: StatementMeta | null =
    rawMeta && typeof rawMeta === 'object'
      ? {
          invoiceTotal: posNum(rawMeta.invoiceTotal),
          dueDate: isoDate(rawMeta.dueDate),
          cardName:
            typeof rawMeta.cardName === 'string' && rawMeta.cardName.trim()
              ? rawMeta.cardName.trim()
              : null,
          cardBrand:
            typeof rawMeta.cardBrand === 'string' && rawMeta.cardBrand.trim()
              ? rawMeta.cardBrand.trim().toUpperCase()
              : null,
          isOpenInvoice: typeof rawMeta.isOpenInvoice === 'boolean' ? rawMeta.isOpenInvoice : undefined,
          bestPurchaseDay: isoDate(rawMeta.bestPurchaseDay),
          overdueAmount: posNum(rawMeta.overdueAmount),
          singlePurchasesTotal: posNum(rawMeta.singlePurchasesTotal),
          installmentPurchasesTotal: posNum(rawMeta.installmentPurchasesTotal),
          installmentInvoicesTotal: posNum(rawMeta.installmentInvoicesTotal),
          creditsAndPayments: signedNum(rawMeta.creditsAndPayments),
          nextInvoicesTotal: posNum(rawMeta.nextInvoicesTotal),
        }
      : null

  // Fallback determinístico: se a IA extraiu o breakdown do resumo mas omitiu o invoiceTotal, calcula pela soma
  if (statementMeta && !statementMeta.invoiceTotal) {
    const computed =
      (statementMeta.overdueAmount ?? 0) +
      (statementMeta.singlePurchasesTotal ?? 0) +
      (statementMeta.installmentPurchasesTotal ?? 0) +
      (statementMeta.installmentInvoicesTotal ?? 0) +
      (statementMeta.creditsAndPayments ?? 0)
    if (computed > 0) {
      statementMeta = {
        ...statementMeta,
        invoiceTotal: Math.round(computed * 100) / 100,
      }
    }
  }

  return { items, statementMeta }
}

export async function refineCategoriesWithGemini(
  items: ParsedImportItem[],
  categories: Category[],
): Promise<ParsedImportItem[]> {
  if (!isAiAvailable() || items.length === 0) return items

  const catList = categories
    .filter((c) => c.active)
    .map((c) => `${c.id}: ${c.name} (${c.type})`)
    .join('\n')

  const compactInput = items.slice(0, 80).map((it) => ({
    tempId: it.tempId,
    description: it.description,
    type: it.type,
    amount: it.amount,
  }))

  const prompt = [
    'Classifique cada lançamento bancário brasileiro na categoria mais adequada.',
    'Categorias disponíveis:',
    catList,
    'Lançamentos:',
    JSON.stringify(compactInput),
  ].join('\n')

  try {
    const parsed = await callGemini([{ text: prompt }], {
      type: 'OBJECT',
      properties: {
        classifications: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              tempId: { type: 'STRING' },
              categoryId: { type: 'STRING' },
            },
            required: ['tempId', 'categoryId'],
          },
        },
      },
      required: ['classifications'],
    })

    const validIds = new Set(categories.map((c) => c.id))
    const map = new Map<string, string>()
    for (const c of parsed?.classifications ?? []) {
      if (c?.tempId && validIds.has(c?.categoryId)) {
        map.set(c.tempId, c.categoryId)
      }
    }

    return items.map((it) => ({
      ...it,
      categoryId: map.get(it.tempId) ?? it.categoryId,
    }))
  } catch {
    return items
  }
}
