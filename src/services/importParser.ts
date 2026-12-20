import type { Category, CategoryRule, TransactionType } from '../types/finance'

export interface ParsedImportItem {
  tempId: string
  type: TransactionType
  amount: number
  description: string
  date: string // YYYY-MM-DD
  categoryId: string
  status: 'paid' | 'pending'
  isCreditCard?: boolean
  installment?: string
  /** Id do lançamento no banco (ex: "pluggy:<id>"), para não importar duas vezes. */
  externalId?: string
  /** Movimentação interna que não soma em ganhos/gastos (ver logic/transfers). */
  isTransfer?: boolean
}

// Palavras genéricas de extrato que não identificam o estabelecimento.
const KEY_STOPWORDS = new Set([
  'compra', 'cartao', 'debito', 'credito', 'pagto', 'pagamento', 'pix', 'transf',
  'transferencia', 'enviada', 'enviado', 'recebida', 'recebido', 'ted', 'doc', 'boleto',
  'saque', 'tarifa', 'com', 'para', 'por',
])

/**
 * Chave estável de uma descrição para as categorias aprendidas: minúsculas, sem acento,
 * sem números, símbolos nem palavras genéricas de extrato; só as 2 primeiras palavras
 * com 3+ letras. "POSTO SHELL 0123 PALMAS" e "Posto Shell 77" geram a mesma chave.
 * Chaves curtas demais (menos de 5 letras) não aprendem nada, para não pegar tudo.
 */
export function descriptionKey(description: string): string {
  const words = description
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !KEY_STOPWORDS.has(w))
  const key = words.slice(0, 2).join(' ')
  return key.length >= 5 ? key : ''
}

/** Aplica as categorias aprendidas (têm prioridade sobre palavras-chave e IA). */
export function applyCategoryRules(
  items: ParsedImportItem[],
  rules: CategoryRule[],
  categories: Category[],
): ParsedImportItem[] {
  if (rules.length === 0) return items
  const byKey = new Map(rules.map((r) => [r.id, r.categoryId]))
  return items.map((item) => {
    const categoryId = byKey.get(descriptionKey(item.description))
    if (!categoryId) return item
    const cat = categories.find((c) => c.id === categoryId && c.active)
    // Só vale se a categoria ainda existe e é do mesmo tipo (ganho/gasto) do lançamento.
    return cat && cat.type === item.type ? { ...item, categoryId } : item
  })
}

export function inferFinanceCategoryId(
  description: string,
  type: TransactionType,
  categories: Category[],
): string {
  const lower = description.toLowerCase()
  const activeForType = categories.filter((c) => c.type === type && c.active)

  const findByIdOrFallback = (preferredId: string) => {
    const found = activeForType.find((c) => c.id === preferredId)
    if (found) return found.id
    return activeForType[0]?.id ?? (type === 'income' ? 'inc-outros' : 'exp-outros')
  }

  if (type === 'income') {
    if (/sal[aá]rio|folha|vencimento|holerite|remunera/.test(lower)) {
      return findByIdOrFallback('inc-salario')
    }
    if (/projeto|reden[cç][aã]o|esmat|consultoria|freela|servi[cç]o/.test(lower)) {
      return findByIdOrFallback('inc-projetos')
    }
    return findByIdOrFallback('inc-outros')
  }

  const rules: { categoryId: string; pattern: RegExp }[] = [
    {
      categoryId: 'exp-cartao',
      pattern: /fatura|cart[aã]o|ourocard|visa|mastercard|nubank|bb cart/,
    },
    {
      categoryId: 'exp-moradia',
      pattern:
        /energia|energisa|el[eé]trica|[aá]gua|saneatins|brk|aluguel|condom[ií]nio|internet|vivo|claro|tim|oi |telefone|g[aá]s|iptu/,
    },
    {
      categoryId: 'exp-saude',
      pattern:
        /sa[uú]de|allcare|unimed|amil|sulam[eé]rica|farm[aá]cia|drogasil|drogaria|pague menos|m[eé]dic|cl[ií]nica|exame|laborat[oó]rio|hospital|dentista/,
    },
    {
      categoryId: 'exp-educacao',
      pattern:
        /escola|col[eé]gio|faculdade|universidade|curso|mariana|alice|mesada|mensalidade|material escolar|livro|ingles|ingl[eê]s/,
    },
    {
      categoryId: 'exp-mercado',
      pattern:
        /supermercado|mercado|atacad[aã]o|assa[ií]|quartetto|super big|carrefour|hortifruti|padaria|a[cç]ougue|feira|mercearia|sacol[aã]o/,
    },
    {
      categoryId: 'exp-transporte',
      pattern:
        /posto|combust[ií]vel|gasolina|etanol|uber|99app|estacionamento|ped[aá]gio|oficina|ipva|detran|seguro auto|pneu/,
    },
    {
      categoryId: 'exp-lazer',
      pattern:
        /restaurante|ifood|lanchonete|pizza|hamb[uú]rguer|bar |caf[eé]|cinema|netflix|spotify|disney|youtube|viagem|hotel|passeio|shopping/,
    },
    {
      categoryId: 'exp-casa',
      pattern:
        /amazon|mercado livre|shopee|magalu|magazine|leroy|casa|roupa|cal[cç]ado|renner|riachuelo|c&a|m[oó]veis|eletro/,
    },
  ]

  for (const rule of rules) {
    if (rule.pattern.test(lower)) {
      return findByIdOrFallback(rule.categoryId)
    }
  }

  return findByIdOrFallback('exp-outros')
}

function normalizeDateString(raw: string): string {
  const clean = raw.trim()
  // OFX: YYYYMMDD ou YYYYMMDDHHMMSS
  const ofxMatch = clean.match(/^(\d{4})(\d{2})(\d{2})/)
  if (ofxMatch) {
    return `${ofxMatch[1]}-${ofxMatch[2]}-${ofxMatch[3]}`
  }
  // ISO: YYYY-MM-DD
  const isoMatch = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`
  }
  // BR: DD/MM/YYYY ou DD-MM-YYYY
  const brMatch = clean.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/)
  if (brMatch) {
    return `${brMatch[3]}-${brMatch[2].padStart(2, '0')}-${brMatch[1].padStart(2, '0')}`
  }
  // BR curto: DD/MM/YY
  const brShort = clean.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2})$/)
  if (brShort) {
    return `20${brShort[3]}-${brShort[2].padStart(2, '0')}-${brShort[1].padStart(2, '0')}`
  }
  return new Date().toISOString().slice(0, 10)
}

function parseLocalizedNumber(raw: string): number {
  const clean = raw.replace(/[R$\s"]/g, '').trim()
  if (!clean) return NaN

  // Se tiver vírgula como separador decimal (formato BR: 1.234,56 ou -250,90)
  if (/,\d{1,2}$/.test(clean)) {
    return Number(clean.replace(/\./g, '').replace(',', '.'))
  }
  // Formato US/OFX: -1234.56
  return Number(clean.replace(/,/g, ''))
}

export function parseOfxContent(
  content: string,
  categories: Category[],
): ParsedImportItem[] {
  const blocks = content.match(/<STMTTRN>[\s\S]*?<\/STMTTRN>/gi) ?? []
  const items: ParsedImportItem[] = []

  const extractTag = (block: string, tag: string): string => {
    const regex = new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i')
    return block.match(regex)?.[1]?.trim() ?? ''
  }

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]
    const rawAmount = extractTag(block, 'TRNAMT')
    const rawDate = extractTag(block, 'DTPOSTED')
    const memo = extractTag(block, 'MEMO')
    const name = extractTag(block, 'NAME')
    const trnType = extractTag(block, 'TRNTYPE').toUpperCase()

    const num = parseLocalizedNumber(rawAmount)
    if (!Number.isFinite(num) || num === 0) continue

    const type: TransactionType =
      num > 0 && trnType !== 'DEBIT' ? 'income' : 'expense'
    const description = (memo || name || 'Lançamento bancário')
      .replace(/\s+/g, ' ')
      .trim()
    const date = normalizeDateString(rawDate)

    items.push({
      tempId: `ofx-${i}-${Date.now()}`,
      type,
      amount: Math.round(Math.abs(num) * 100) / 100,
      description,
      date,
      categoryId: inferFinanceCategoryId(description, type, categories),
      status: 'paid',
    })
  }

  return items
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  result.push(current.trim())
  return result
}

export function parseCsvContent(
  content: string,
  categories: Category[],
): ParsedImportItem[] {
  const lines = content
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)

  if (lines.length < 2) return []

  const firstLine = lines[0]
  const delimiter =
    (firstLine.match(/;/g)?.length ?? 0) >= (firstLine.match(/,/g)?.length ?? 0)
      ? ';'
      : ','

  const headerCols = splitCsvLine(firstLine, delimiter).map((h) =>
    h.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
  )

  let dateIdx = headerCols.findIndex((h) => /data|date|vencimento/.test(h))
  let descIdx = headerCols.findIndex((h) =>
    /descri|hist|lancamento|estabelecimento|memo|titulo|nome/.test(h),
  )
  let amountIdx = headerCols.findIndex((h) => /valor|amount|quantia|total/.test(h))
  let typeIdx = headerCols.findIndex((h) => /tipo|natureza|d\/c|dc/.test(h))

  const hasHeader = dateIdx >= 0 || descIdx >= 0 || amountIdx >= 0
  if (dateIdx < 0) dateIdx = 0
  if (descIdx < 0) descIdx = 1
  if (amountIdx < 0) amountIdx = Math.min(2, headerCols.length - 1)

  const items: ParsedImportItem[] = []
  const startRow = hasHeader ? 1 : 0

  for (let r = startRow; r < lines.length; r++) {
    const cols = splitCsvLine(lines[r], delimiter)
    if (cols.length < 2) continue

    const rawDate = cols[dateIdx] ?? ''
    const rawDesc = cols[descIdx] ?? 'Lançamento importado'
    const rawAmount = cols[amountIdx] ?? ''
    const rawType = typeIdx >= 0 ? (cols[typeIdx] ?? '').toLowerCase() : ''

    const num = parseLocalizedNumber(rawAmount)
    if (!Number.isFinite(num) || num === 0) continue

    let type: TransactionType = num < 0 ? 'expense' : 'income'
    if (/ganho|cr[eé]dito|entrada|receita|\bc\b/.test(rawType)) {
      type = 'income'
    } else if (/gasto|d[eé]bito|sa[ií]da|despesa|\bd\b/.test(rawType)) {
      type = 'expense'
    } else if (num > 0 && /fatura|compra|parcela/.test(firstLine.toLowerCase())) {
      // Em CSV de fatura de cartão, valores positivos costumam ser despesas
      type = 'expense'
    }

    const description = rawDesc.replace(/\s+/g, ' ').trim() || 'Lançamento importado'
    const date = normalizeDateString(rawDate)

    items.push({
      tempId: `csv-${r}-${Date.now()}`,
      type,
      amount: Math.round(Math.abs(num) * 100) / 100,
      description,
      date,
      categoryId: inferFinanceCategoryId(description, type, categories),
      status: 'paid',
    })
  }

  return items
}
