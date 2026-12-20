// Supabase Edge Function: pluggy-proxy
// Lê contas e lançamentos do Banco do Brasil (ou outro banco) conectado no
// Meu Pluggy (Pluggy Passport → "Acesso à API"), sem expor as chaves no navegador.
//
// Secrets necessários (Painel do Supabase → Edge Functions → Secrets):
//   PLUGGY_CLIENT_ID          Client ID gerado no Meu Pluggy
//   PLUGGY_CLIENT_SECRET      Client Secret gerado no Meu Pluggy (aparece só uma vez)
//   PLUGGY_ITEM_IDS           itemId(s) das conexões liberadas, separados por vírgula
//   PLUGGY_ALLOWED_USER_IDS   id(s) do usuário Supabase dono das contas, separados por vírgula
//
// Regras:
// - Exige login (Authorization: Bearer <token do usuário>) e perfil ativo.
// - Só os usuários em PLUGGY_ALLOWED_USER_IDS podem ler, porque os dados são da
//   conta bancária pessoal do dono das chaves (o app tem outros usuários).
// - Só aceita contas que pertencem aos itens configurados.
// - Devolve só os campos que o app usa; nunca devolve nem registra as chaves.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const ALLOWED_ORIGINS = new Set(['https://financas.swrdev.com.br']);
const PLUGGY_API = 'https://api.pluggy.ai';
const MAX_BODY_BYTES = 16 * 1024;
const MAX_TRANSACTION_PAGES = 20;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ID_RE = /^[A-Za-z0-9-]{8,64}$/;

function isLocalhost(origin: string): boolean {
  try {
    const { hostname } = new URL(origin);
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
  } catch {
    return false;
  }
}

function corsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin && (ALLOWED_ORIGINS.has(origin) || isLocalhost(origin))) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

function json(status: number, body: unknown, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

function errorBody(message: string) {
  return { error: { message } };
}

function csvEnv(name: string): string[] {
  return (Deno.env.get(name) ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

class PluggyError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// Chave de API da Pluggy (vale ~2 h). Reaproveitada enquanto a instância estiver viva.
let cachedApiKey: { key: string; expiresAt: number } | null = null;

async function getPluggyApiKey(): Promise<string> {
  if (cachedApiKey && cachedApiKey.expiresAt > Date.now()) return cachedApiKey.key;
  const clientId = (Deno.env.get('PLUGGY_CLIENT_ID') ?? '').trim();
  const clientSecret = (Deno.env.get('PLUGGY_CLIENT_SECRET') ?? '').trim();
  if (!clientId || !clientSecret) {
    throw new PluggyError(500, 'Chaves da Pluggy não configuradas no servidor.');
  }
  const resp = await fetch(`${PLUGGY_API}/auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId, clientSecret }),
  });
  if (!resp.ok) {
    console.error('pluggy-proxy: /auth falhou com status', resp.status);
    throw new PluggyError(
      502,
      resp.status === 401 || resp.status === 403
        ? 'A Pluggy recusou as chaves. Gere um novo Client Secret no Meu Pluggy e atualize o secret.'
        : 'Não foi possível autenticar na Pluggy agora.',
    );
  }
  const data = await resp.json();
  const key = typeof data?.apiKey === 'string' ? data.apiKey : '';
  if (!key) throw new PluggyError(502, 'Resposta inesperada da Pluggy.');
  // Margem de segurança: renova antes das 2 h.
  cachedApiKey = { key, expiresAt: Date.now() + 90 * 60 * 1000 };
  return key;
}

async function pluggyGet(path: string, params: Record<string, string> = {}): Promise<any> {
  const url = new URL(`${PLUGGY_API}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  let apiKey = await getPluggyApiKey();
  let resp = await fetch(url, { headers: { 'X-API-KEY': apiKey, Accept: 'application/json' } });
  if (resp.status === 401) {
    // Chave expirou antes do previsto: gera outra e tenta uma vez.
    cachedApiKey = null;
    apiKey = await getPluggyApiKey();
    resp = await fetch(url, { headers: { 'X-API-KEY': apiKey, Accept: 'application/json' } });
  }
  if (!resp.ok) {
    console.error(`pluggy-proxy: GET ${path} falhou com status`, resp.status);
    if (resp.status === 404) throw new PluggyError(404, 'Conexão bancária não encontrada na Pluggy.');
    if (resp.status === 429) throw new PluggyError(429, 'Limite de consultas da Pluggy atingido. Tente mais tarde.');
    throw new PluggyError(502, 'A Pluggy não respondeu como esperado.');
  }
  return resp.json();
}

interface SafeAccount {
  id: string;
  itemId: string;
  type: string;
  subtype: string;
  name: string;
  number: string;
  balance: number;
  currencyCode: string;
  creditLimit?: number | null;
  availableCreditLimit?: number | null;
  balanceDueDate?: string | null;
  brand?: string | null;
}

interface SafeItem {
  id: string;
  connectorName: string;
  status: string;
  lastUpdatedAt: string | null;
  consentExpiresAt: string | null;
  executionStatus: string;
  errorCode: string | null;
  /** Situação de cada produto (contas, cartões, transações...) segundo a Pluggy. */
  products: Record<string, string>;
  accountCount: number;
}

// Resume item.statusDetail sem repassar dados pessoais: só "ok" ou o aviso/erro de cada produto.
function summarizeStatusDetail(detail: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!detail || typeof detail !== 'object') return out;
  for (const [product, value] of Object.entries(detail as Record<string, any>)) {
    if (!value || typeof value !== 'object') continue;
    const warning = value.warning?.code ?? value.warning?.message;
    out[product] = warning
      ? String(warning).slice(0, 120)
      : value.isUpdated === false
        ? 'não atualizado'
        : 'ok';
  }
  return out;
}

async function loadItemsAndAccounts(itemIds: string[]) {
  const items: SafeItem[] = [];
  const accounts: SafeAccount[] = [];
  for (const itemId of itemIds) {
    const item = await pluggyGet(`items/${encodeURIComponent(itemId)}`);
    items.push({
      id: String(item.id),
      connectorName: String(item.connector?.name ?? 'Banco'),
      status: String(item.status ?? ''),
      lastUpdatedAt: item.lastUpdatedAt ?? null,
      consentExpiresAt: item.consentExpiresAt ?? null,
      executionStatus: String(item.executionStatus ?? ''),
      errorCode: item.error?.code ? String(item.error.code) : null,
      products: summarizeStatusDetail(item.statusDetail),
      accountCount: 0,
    });
    const page = await pluggyGet('accounts', { itemId });
    items[items.length - 1].accountCount = Array.isArray(page?.results) ? page.results.length : 0;
    for (const a of page?.results ?? []) {
      accounts.push({
        id: String(a.id),
        itemId: String(a.itemId ?? itemId),
        type: String(a.type ?? ''),
        subtype: String(a.subtype ?? ''),
        name: String(a.marketingName || a.name || 'Conta'),
        number: String(a.number ?? ''),
        balance: Number(a.balance ?? 0),
        currencyCode: String(a.currencyCode ?? 'BRL'),
        creditLimit: a.creditData?.creditLimit ?? null,
        availableCreditLimit: a.creditData?.availableCreditLimit ?? null,
        balanceDueDate: a.creditData?.balanceDueDate ?? null,
        brand: a.creditData?.brand ?? null,
      });
    }
  }
  return { items, accounts };
}

async function loadTransactions(accountId: string, from: string, to: string) {
  const results: unknown[] = [];
  let after: string | null = null;
  for (let page = 0; page < MAX_TRANSACTION_PAGES; page++) {
    const params: Record<string, string> = { accountId, dateFrom: from, dateTo: to };
    if (after) params.after = after;
    const data = await pluggyGet('v2/transactions', params);
    for (const t of data?.results ?? []) {
      const meta = t.creditCardMetadata ?? null;
      results.push({
        id: String(t.id),
        date: String(t.date ?? '').slice(0, 10),
        description: String(t.description ?? t.descriptionRaw ?? ''),
        amount: Number(t.amount ?? 0),
        type: t.type === 'CREDIT' ? 'CREDIT' : 'DEBIT',
        status: t.status === 'PENDING' ? 'PENDING' : 'POSTED',
        category: t.category ?? null,
        installmentNumber: meta?.installmentNumber ?? null,
        totalInstallments: meta?.totalInstallments ?? null,
        purchaseDate: meta?.purchaseDate ? String(meta.purchaseDate).slice(0, 10) : null,
      });
    }
    const next: string | null = data?.next ?? null;
    if (!next) break;
    after = new URL(next, PLUGGY_API).searchParams.get('after');
    if (!after) break;
  }
  return results;
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  const cors = corsHeaders(origin);

  if (origin && !cors['Access-Control-Allow-Origin']) {
    return json(403, errorBody('Origem não permitida.'), cors);
  }
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: cors });
  }
  if (req.method !== 'POST') {
    return json(405, errorBody('Método não permitido.'), cors);
  }

  let body: Record<string, unknown>;
  try {
    const buf = new Uint8Array(await req.arrayBuffer());
    if (buf.byteLength > MAX_BODY_BYTES) {
      return json(413, errorBody('Requisição muito grande.'), cors);
    }
    body = JSON.parse(new TextDecoder().decode(buf) || '{}');
  } catch {
    return json(400, errorBody('JSON inválido.'), cors);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return json(401, errorBody('Faça login para conectar o banco.'), cors);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) {
    console.error('pluggy-proxy: SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY ausentes');
    return json(500, errorBody('Servidor mal configurado.'), cors);
  }
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  const user = userData?.user;
  if (userErr || !user) {
    return json(401, errorBody('Sessão inválida ou expirada. Entre novamente.'), cors);
  }

  const { data: profile, error: profileErr } = await admin
    .from('profiles')
    .select('is_active')
    .eq('id', user.id)
    .maybeSingle();
  if (profileErr) {
    console.error('pluggy-proxy: erro ao ler perfil', profileErr.message);
    return json(500, errorBody('Não foi possível verificar seu acesso.'), cors);
  }
  if (!profile?.is_active) {
    return json(403, errorBody('Sua conta ainda não foi aprovada.'), cors);
  }

  const allowedUsers = csvEnv('PLUGGY_ALLOWED_USER_IDS');
  if (!allowedUsers.includes(user.id)) {
    return json(
      403,
      errorBody('A conexão bancária do Meu Pluggy está liberada só para o dono das contas.'),
      cors,
    );
  }

  const itemIds = csvEnv('PLUGGY_ITEM_IDS');
  if (itemIds.length === 0) {
    return json(500, errorBody('Nenhuma conexão (PLUGGY_ITEM_IDS) configurada no servidor.'), cors);
  }

  const action = typeof body.action === 'string' ? body.action : '';
  try {
    if (action === 'accounts') {
      return json(200, await loadItemsAndAccounts(itemIds), cors);
    }

    if (action === 'transactions') {
      const accountId = typeof body.accountId === 'string' ? body.accountId.trim() : '';
      const from = typeof body.from === 'string' ? body.from : '';
      const to = typeof body.to === 'string' ? body.to : '';
      if (!ID_RE.test(accountId)) return json(400, errorBody('Conta inválida.'), cors);
      if (!DATE_RE.test(from) || !DATE_RE.test(to) || from > to) {
        return json(400, errorBody('Período inválido.'), cors);
      }
      // Garante que a conta pertence a uma das conexões liberadas.
      const { accounts } = await loadItemsAndAccounts(itemIds);
      if (!accounts.some((a) => a.id === accountId)) {
        return json(403, errorBody('Esta conta não faz parte das conexões liberadas.'), cors);
      }
      const transactions = await loadTransactions(accountId, from, to);
      return json(200, { transactions }, cors);
    }

    return json(400, errorBody('Ação desconhecida.'), cors);
  } catch (err) {
    if (err instanceof PluggyError) {
      return json(err.status, errorBody(err.message), cors);
    }
    console.error('pluggy-proxy: erro inesperado', err instanceof Error ? err.message : String(err));
    return json(502, errorBody('Não foi possível falar com a Pluggy agora.'), cors);
  }
});
