import type { Category, CreditCardItem, Transaction, TransactionStatus, TransactionType } from '../types/finance'
import { loadGeminiApiKey } from './geminiService'
import { inferFinanceCategoryId } from './importParser'
import { getTransactionMonthKey } from '../utils/format'

const GEMINI_MODEL = 'gemini-3.5-flash-lite'
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`

export interface DeleteTransactionsAction {
  type: 'delete_transactions'
  ids: string[]
  summary: string
}

export interface UpdateTransactionsPatch {
  description?: string
  amount?: number
  categoryId?: string
  date?: string
  budgetMonth?: string | null
  status?: TransactionStatus
  isFixed?: boolean
}

export interface UpdateTransactionsAction {
  type: 'update_transactions'
  ids: string[]
  patch: UpdateTransactionsPatch
  summary: string
}

export interface AddTransactionDraft {
  description: string
  amount: number
  type: TransactionType
  categoryId: string
  date: string
  budgetMonth?: string
  status?: TransactionStatus
  isFixed?: boolean
  isCreditCard?: boolean
}

export interface AddTransactionsAction {
  type: 'add_transactions'
  items: AddTransactionDraft[]
  repeatMonths?: number
  summary: string
}

export interface DeleteCardItemsAction {
  type: 'delete_card_items'
  ids: string[]
  summary: string
}

export interface NavigateMonthAction {
  type: 'navigate_month'
  monthKey: string
  view?: 'dashboard' | 'card_statement'
  summary: string
}

export type AssistantAction =
  | DeleteTransactionsAction
  | UpdateTransactionsAction
  | AddTransactionsAction
  | DeleteCardItemsAction
  | NavigateMonthAction

export interface AssistantChatTurn {
  role: 'user' | 'assistant'
  text: string
}

export interface AssistantResponse {
  reply: string
  actions: AssistantAction[]
}

export interface AssistantContextData {
  currentMonthKey: string
  activeView: 'dashboard' | 'card_statement'
  categories: Category[]
  transactions: Transaction[]
  cardItems: CreditCardItem[]
}

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    reply: {
      type: 'STRING',
      description: 'Resposta clara, concisa e amigável em português do Brasil explicando o que foi encontrado ou proposto.',
    },
    actions: {
      type: 'ARRAY',
      description: 'Lista de ações estruturadas para manipular o sistema. Deixe vazio se for apenas uma pergunta de consulta.',
      items: {
        type: 'OBJECT',
        properties: {
          type: {
            type: 'STRING',
            enum: [
              'delete_transactions',
              'update_transactions',
              'add_transactions',
              'delete_card_items',
              'navigate_month',
            ],
          },
          summary: { type: 'STRING' },
          ids: {
            type: 'ARRAY',
            nullable: true,
            items: { type: 'STRING' },
          },
          patch: {
            type: 'OBJECT',
            nullable: true,
            properties: {
              description: { type: 'STRING', nullable: true },
              amount: { type: 'NUMBER', nullable: true },
              categoryId: { type: 'STRING', nullable: true },
              date: { type: 'STRING', nullable: true },
              budgetMonth: { type: 'STRING', nullable: true },
              status: { type: 'STRING', enum: ['paid', 'pending'], nullable: true },
              isFixed: { type: 'BOOLEAN', nullable: true },
            },
          },
          items: {
            type: 'ARRAY',
            nullable: true,
            items: {
              type: 'OBJECT',
              properties: {
                description: { type: 'STRING' },
                amount: { type: 'NUMBER' },
                type: { type: 'STRING', enum: ['income', 'expense'] },
                categoryId: { type: 'STRING' },
                date: { type: 'STRING' },
                budgetMonth: { type: 'STRING', nullable: true },
                status: { type: 'STRING', enum: ['paid', 'pending'], nullable: true },
                isFixed: { type: 'BOOLEAN', nullable: true },
                isCreditCard: { type: 'BOOLEAN', nullable: true },
              },
              required: ['description', 'amount', 'type', 'categoryId', 'date'],
            },
          },
          repeatMonths: { type: 'INTEGER', nullable: true },
          monthKey: { type: 'STRING', nullable: true },
          view: { type: 'STRING', enum: ['dashboard', 'card_statement'], nullable: true },
        },
        required: ['type', 'summary'],
      },
    },
  },
  required: ['reply', 'actions'],
}

export async function askFinanceAssistant(
  userMessage: string,
  history: AssistantChatTurn[],
  context: AssistantContextData,
): Promise<AssistantResponse> {
  const apiKey = loadGeminiApiKey()
  if (!apiKey) {
    throw new Error(
      'Chave da Gemini API não configurada. Abra "Configurações (IA)" na barra lateral para inserir sua API Key.',
    )
  }

  const todayStr = new Date().toISOString().slice(0, 10)
  const activeCategories = context.categories.filter((c) => c.active)
  const categoryMap = new Map(activeCategories.map((c) => [c.id, c.name]))

  // Compacta transações para caber com folga no contexto (até 450 lançamentos)
  const compactTransactions = context.transactions.slice(0, 450).map((t) => ({
    id: t.id,
    d: t.description,
    v: t.amount,
    t: t.type,
    c: t.categoryId,
    cn: categoryMap.get(t.categoryId) ?? t.categoryId,
    dt: t.date,
    pm: getTransactionMonthKey(t),
    s: t.status,
    fx: t.isFixed,
    cc: Boolean(t.isCreditCard),
  }))

  const compactCardItems = context.cardItems.slice(0, 200).map((it) => ({
    id: it.id,
    m: it.monthKey,
    d: it.description,
    v: it.amount,
    dt: it.date,
    c: it.categoryId,
    inst: it.installment ?? '',
  }))

  const catSummary = activeCategories
    .map((c) => `${c.id} (${c.name} - ${c.type === 'income' ? 'Ganho' : 'Despesa'})`)
    .join(', ')

  const systemPrompt = [
    'Você é o Assistente Financeiro inteligente do aplicativo SWR Finanças (família brasileira).',
    'Você pode responder dúvidas sobre as finanças do usuário E executar manipulações reais no sistema retornando ações estruturadas em `actions`.',
    `Data de hoje: ${todayStr}. Mês selecionado atualmente na tela: ${context.currentMonthKey}. Tela atual: ${context.activeView}.`,
    `Categorias disponíveis: ${catSummary}.`,
    '',
    'REGRAS IMPORTANTES:',
    '1. Para excluir lançamentos (ex: "apague X de todos os meses", "exclua os duplicados de 2027"), procure os IDs exatos na lista `transactions` abaixo e retorne uma ação `delete_transactions` com todos os `ids` correspondentes. NUNCA invente IDs.',
    '2. Para editar em lote (ex: mudar valor, renomear, marcar como pago, mudar categoria, mudar mês no painel), retorne `update_transactions` com os `ids` exatos e o objeto `patch` contendo apenas os campos a alterar.',
    '3. Para adicionar lançamentos, retorne `add_transactions`. Se o usuário pedir lançamento fixo mensal para o ano/próximos meses, marque `isFixed: true` e informe `repeatMonths` (ex: 12). Use `date` no formato YYYY-MM-DD.',
    '4. Para excluir compras da Fatura do Cartão, use `delete_card_items` com os `ids` exatos de `cardItems`.',
    '5. Para ir para outro mês ou tela, use `navigate_month` com `monthKey` no formato YYYY-MM e `view` ("dashboard" ou "card_statement").',
    '6. Se o pedido for ambíguo (ex: há mais de um lançamento parecido e não está claro qual apagar), NÃO chute — liste as opções encontradas em `reply` e pergunte ao usuário qual deseja alterar, deixando `actions: []`.',
    '7. Seja objetivo, claro e fale em português do Brasil. Ao propor ações, explique brevemente o que será feito e diga que basta confirmar abaixo.',
    '',
    'LEGENDA DOS DADOS:',
    'transactions: id, d=descrição, v=valor(R$), t=income|expense, c=categoryId, cn=nomeCategoria, dt=dataVencimento(YYYY-MM-DD), pm=mêsNoPainel(YYYY-MM), s=paid|pending, fx=fixo, cc=cartãoCrédito.',
    `transactions (${compactTransactions.length}):`,
    JSON.stringify(compactTransactions),
    '',
    `cardItems (${compactCardItems.length}):`,
    JSON.stringify(compactCardItems),
  ].join('\n')

  const recentHistory = history.slice(-8)
  const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = []

  // Injeta contexto no primeiro turno do histórico ou diretamente na mensagem
  for (const turn of recentHistory) {
    contents.push({
      role: turn.role === 'user' ? 'user' : 'model',
      parts: [{ text: turn.text }],
    })
  }
  contents.push({
    role: 'user',
    parts: [{ text: userMessage }],
  })

  const resp = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemPrompt }],
      },
      contents,
      generationConfig: {
        temperature: 0.15,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
      },
    }),
  })

  if (!resp.ok) {
    let detail = `Erro HTTP ${resp.status}`
    try {
      const err = await resp.json()
      if (err?.error?.message) detail = err.error.message
    } catch {
      // ignore
    }
    if (resp.status === 400 || resp.status === 403) {
      throw new Error(`Chave da Gemini API inválida ou sem permissão (${detail}).`)
    }
    throw new Error(`Falha ao consultar a IA: ${detail}`)
  }

  const data = await resp.json()
  const rawText: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text
  if (!rawText) throw new Error('A IA não retornou uma resposta válida.')

  const parsed = JSON.parse(rawText) as { reply?: string; actions?: Array<Record<string, unknown>> }
  const validTxIds = new Set(context.transactions.map((t) => t.id))
  const validCardIds = new Set(context.cardItems.map((c) => c.id))
  const validCatIds = new Set(activeCategories.map((c) => c.id))

  const sanitizedActions: AssistantAction[] = []
  for (const raw of Array.isArray(parsed.actions) ? parsed.actions : []) {
    const type = String(raw.type ?? '')
    const summary = String(raw.summary ?? '').trim() || 'Ação no sistema'

    if (type === 'delete_transactions') {
      const ids = Array.isArray(raw.ids)
        ? Array.from(new Set(raw.ids.map(String).filter((id) => validTxIds.has(id))))
        : []
      if (ids.length > 0) {
        sanitizedActions.push({ type: 'delete_transactions', ids, summary })
      }
    } else if (type === 'update_transactions') {
      const ids = Array.isArray(raw.ids)
        ? Array.from(new Set(raw.ids.map(String).filter((id) => validTxIds.has(id))))
        : []
      const rawPatch = (raw.patch ?? {}) as Record<string, unknown>
      const patch: UpdateTransactionsPatch = {}
      if (typeof rawPatch.description === 'string' && rawPatch.description.trim()) {
        patch.description = rawPatch.description.trim()
      }
      if (typeof rawPatch.amount === 'number' && Number.isFinite(rawPatch.amount) && rawPatch.amount > 0) {
        patch.amount = Math.round(rawPatch.amount * 100) / 100
      }
      if (typeof rawPatch.categoryId === 'string' && validCatIds.has(rawPatch.categoryId)) {
        patch.categoryId = rawPatch.categoryId
      }
      if (typeof rawPatch.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawPatch.date)) {
        patch.date = rawPatch.date
      }
      if (typeof rawPatch.budgetMonth === 'string' && /^\d{4}-\d{2}$/.test(rawPatch.budgetMonth)) {
        patch.budgetMonth = rawPatch.budgetMonth
      }
      if (rawPatch.status === 'paid' || rawPatch.status === 'pending') {
        patch.status = rawPatch.status
      }
      if (typeof rawPatch.isFixed === 'boolean') {
        patch.isFixed = rawPatch.isFixed
      }
      if (ids.length > 0 && Object.keys(patch).length > 0) {
        sanitizedActions.push({ type: 'update_transactions', ids, patch, summary })
      }
    } else if (type === 'add_transactions') {
      const rawItems = Array.isArray(raw.items) ? raw.items : []
      const items: AddTransactionDraft[] = []
      for (const it of rawItems as Array<Record<string, unknown>>) {
        const desc = typeof it.description === 'string' ? it.description.trim() : ''
        const amount = typeof it.amount === 'number' ? Math.round(Math.abs(it.amount) * 100) / 100 : 0
        const txType: TransactionType = it.type === 'income' ? 'income' : 'expense'
        const date =
          typeof it.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(it.date)
            ? it.date
            : `${context.currentMonthKey}-10`
        const categoryId =
          typeof it.categoryId === 'string' && validCatIds.has(it.categoryId)
            ? it.categoryId
            : inferFinanceCategoryId(desc, txType, activeCategories)

        if (desc && amount > 0) {
          items.push({
            description: desc,
            amount,
            type: txType,
            categoryId,
            date,
            budgetMonth:
              typeof it.budgetMonth === 'string' && /^\d{4}-\d{2}$/.test(it.budgetMonth)
                ? it.budgetMonth
                : undefined,
            status: it.status === 'paid' ? 'paid' : 'pending',
            isFixed: Boolean(it.isFixed),
            isCreditCard: Boolean(it.isCreditCard),
          })
        }
      }
      const repeatMonths =
        typeof raw.repeatMonths === 'number' && raw.repeatMonths > 0
          ? Math.min(Math.round(raw.repeatMonths), 24)
          : undefined
      if (items.length > 0) {
        sanitizedActions.push({ type: 'add_transactions', items, repeatMonths, summary })
      }
    } else if (type === 'delete_card_items') {
      const ids = Array.isArray(raw.ids)
        ? Array.from(new Set(raw.ids.map(String).filter((id) => validCardIds.has(id))))
        : []
      if (ids.length > 0) {
        sanitizedActions.push({ type: 'delete_card_items', ids, summary })
      }
    } else if (type === 'navigate_month') {
      const mk = typeof raw.monthKey === 'string' && /^\d{4}-\d{2}$/.test(raw.monthKey) ? raw.monthKey : ''
      if (mk) {
        sanitizedActions.push({
          type: 'navigate_month',
          monthKey: mk,
          view: raw.view === 'card_statement' ? 'card_statement' : 'dashboard',
          summary,
        })
      }
    }
  }

  return {
    reply: (parsed.reply ?? '').trim() || 'Pronto! Veja o resultado abaixo.',
    actions: sanitizedActions,
  }
}
