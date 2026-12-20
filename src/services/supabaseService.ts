import type {
  CardStatementSummary,
  Category,
  CategoryRule,
  CreditCardItem,
  Debt,
  FinanceNote,
  Goal,
  Transaction,
} from '../types/finance'

export const SUPABASE_URL = 'https://shrfbvhyrjojgnfhjeei.supabase.co'
export const SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_kP-v85RtOgpvaArWEov0Og_S6WE6lOR'

const AUTH_SESSION_KEY = 'swr_financas_auth_session_v1'
const LAST_SYNC_AT_KEY = 'swr_financas_last_sync_at_v1'

export interface UserProfile {
  id: string
  email: string
  fullName: string
  role: 'admin' | 'user'
  isActive: boolean
  createdAt?: string
}

export interface AuthSession {
  accessToken: string
  refreshToken: string
  expiresAt: number
  userId: string
  email: string
  profile: UserProfile | null
}

export interface FinanceCloudPayload {
  version: number
  updatedAt: string
  categories: Category[]
  transactions: Transaction[]
  cardItems?: CreditCardItem[]
  cardSummaries?: CardStatementSummary[]
  debts?: Debt[]
  goals?: Goal[]
  notes?: FinanceNote[]
  categoryRules?: CategoryRule[]
  avatarDataUrl?: string
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = 15000,
  retries = 1,
): Promise<Response> {
  let lastError: unknown
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), timeoutMs)
    try {
      return await fetch(url, { ...options, signal: controller.signal })
    } catch (err) {
      lastError = err
      if (attempt < retries) {
        await new Promise((resolve) => window.setTimeout(resolve, 1200))
        continue
      }
    } finally {
      window.clearTimeout(timer)
    }
  }

  if (lastError instanceof DOMException && lastError.name === 'AbortError') {
    throw new Error('Tempo esgotado ao conectar ao Supabase. Trabalhando com dados locais.')
  }
  throw new Error('Sem resposta do Supabase no momento. Seus dados continuam salvos localmente.')
}

function baseHeaders(accessToken?: string): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: SUPABASE_PUBLISHABLE_KEY,
    'Content-Type': 'application/json',
  }
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`
  }
  return headers
}

async function parseError(resp: Response, fallback: string): Promise<string> {
  try {
    const data = await resp.json()
    const raw =
      data?.msg || data?.error_description || data?.message || data?.error || ''
    if (typeof raw === 'string' && raw.trim()) {
      const lower = raw.toLowerCase()
      if (lower.includes('invalid login credentials')) {
        return 'E-mail ou senha incorretos.'
      }
      if (lower.includes('email not confirmed')) {
        return 'Confirme seu e-mail pelo link enviado antes de entrar.'
      }
      if (lower.includes('user already registered')) {
        return 'Este e-mail já está cadastrado. Tente fazer login.'
      }
      if (lower.includes('password should be at least')) {
        return 'A senha deve ter pelo menos 6 caracteres.'
      }
      if (
        lower.includes('finance_backups') &&
        (lower.includes('does not exist') || lower.includes('could not find'))
      ) {
        return 'Tabela finance_backups ainda não criada no Supabase. Execute o SQL supabase-financas-schema.sql no SQL Editor.'
      }
      if (
        lower.includes('admin_delete_user') &&
        (lower.includes('could not find') || lower.includes('does not exist'))
      ) {
        return 'Função admin_delete_user ainda não criada no Supabase. Execute o SQL atualizado no SQL Editor.'
      }
      return raw
    }
  } catch {
    // ignore parse error
  }
  return fallback
}

export function getStoredAuthSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(AUTH_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AuthSession
    if (parsed && parsed.accessToken && parsed.userId) {
      return parsed
    }
  } catch {
    // ignore corrupted session
  }
  return null
}

function saveAuthSession(session: AuthSession | null): void {
  if (session) {
    localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session))
  } else {
    localStorage.removeItem(AUTH_SESSION_KEY)
  }
}

export function getLastCloudSyncAt(): string | null {
  const val = localStorage.getItem(LAST_SYNC_AT_KEY)
  return val && val.trim() ? val.trim() : null
}

function setLastCloudSyncAt(iso: string): void {
  localStorage.setItem(LAST_SYNC_AT_KEY, iso)
}

export async function refreshAccessTokenIfNeeded(
  session: AuthSession,
): Promise<AuthSession> {
  if (Date.now() < session.expiresAt - 120_000) {
    return session
  }
  if (!session.refreshToken) return session

  let resp: Response
  try {
    resp = await fetchWithTimeout(
      `${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`,
      {
        method: 'POST',
        headers: baseHeaders(),
        body: JSON.stringify({ refresh_token: session.refreshToken }),
      },
      12000,
    )
  } catch {
    return session
  }
  if (!resp.ok) {
    return session
  }
  const data = await resp.json()
  const updated: AuthSession = {
    ...session,
    accessToken: data.access_token || session.accessToken,
    refreshToken: data.refresh_token || session.refreshToken,
    expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
  }
  saveAuthSession(updated)
  return updated
}

export async function fetchMyProfile(
  session: AuthSession,
): Promise<UserProfile | null> {
  const fresh = await refreshAccessTokenIfNeeded(session)
  let resp: Response
  try {
    resp = await fetchWithTimeout(
      `${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(
        fresh.userId,
      )}&select=id,email,full_name,role,is_active,created_at`,
      {
        method: 'GET',
        headers: baseHeaders(fresh.accessToken),
      },
      12000,
    )
  } catch {
    return fresh.profile
  }
  if (!resp.ok) return fresh.profile
  const rows = await resp.json()
  if (!Array.isArray(rows) || rows.length === 0) return null
  const row = rows[0]
  const profile: UserProfile = {
    id: row.id,
    email: row.email || fresh.email,
    fullName: row.full_name || '',
    role: row.role === 'admin' ? 'admin' : 'user',
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
  }
  saveAuthSession({ ...fresh, profile })
  return profile
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<{ session: AuthSession; profile: UserProfile | null }> {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: baseHeaders(),
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      password,
    }),
  })
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Não foi possível entrar.'))
  }
  const data = await resp.json()
  const session: AuthSession = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
    userId: data.user?.id,
    email: data.user?.email || email.trim().toLowerCase(),
    profile: null,
  }
  saveAuthSession(session)
  const profile = await fetchMyProfile(session)
  return { session: { ...session, profile }, profile }
}

export async function signUpWithEmail(
  fullName: string,
  email: string,
  password: string,
): Promise<{
  session: AuthSession | null
  profile: UserProfile | null
  needsEmailConfirmation: boolean
}> {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
    method: 'POST',
    headers: baseHeaders(),
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      password,
      data: { full_name: fullName.trim() },
    }),
  })
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Não foi possível criar a conta.'))
  }
  const data = await resp.json()

  if (!data.access_token) {
    return {
      session: null,
      profile: null,
      needsEmailConfirmation: true,
    }
  }

  const session: AuthSession = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
    userId: data.user?.id,
    email: data.user?.email || email.trim().toLowerCase(),
    profile: null,
  }
  saveAuthSession(session)
  const profile = await fetchMyProfile(session)
  return {
    session: { ...session, profile },
    profile,
    needsEmailConfirmation: false,
  }
}

export async function signOutAccount(): Promise<void> {
  const current = getStoredAuthSession()
  if (current?.accessToken) {
    fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: 'POST',
      headers: baseHeaders(current.accessToken),
    }).catch(() => {})
  }
  saveAuthSession(null)
}

/** Altera a senha do próprio usuário logado (PUT /auth/v1/user). */
export async function updateMyPassword(session: AuthSession, newPassword: string): Promise<void> {
  const clean = newPassword.trim()
  if (clean.length < 6) throw new Error('A nova senha deve ter pelo menos 6 caracteres.')
  const fresh = await refreshAccessTokenIfNeeded(session)
  const resp = await fetchWithTimeout(`${SUPABASE_URL}/auth/v1/user`, {
    method: 'PUT',
    headers: baseHeaders(fresh.accessToken),
    body: JSON.stringify({ password: clean }),
  })
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Não foi possível alterar a senha.'))
  }
}

/** Envia e-mail oficial do Supabase para redefinir a senha de um usuário. */
export async function sendPasswordResetEmail(email: string): Promise<void> {
  const clean = email.trim().toLowerCase()
  if (!clean || !clean.includes('@')) throw new Error('E-mail inválido.')
  const resp = await fetchWithTimeout(`${SUPABASE_URL}/auth/v1/recover`, {
    method: 'POST',
    headers: baseHeaders(),
    body: JSON.stringify({ email: clean }),
  })
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Não foi possível enviar o e-mail de redefinição.'))
  }
}

// --- Administração de Usuários (mesma tabela profiles do SWR Compras) ---

export async function adminListAllUsers(
  session: AuthSession,
): Promise<UserProfile[]> {
  const fresh = await refreshAccessTokenIfNeeded(session)
  const resp = await fetch(
    `${SUPABASE_URL}/rest/v1/profiles?select=id,email,full_name,role,is_active,created_at&order=created_at.desc`,
    {
      method: 'GET',
      headers: baseHeaders(fresh.accessToken),
    },
  )
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Erro ao carregar usuários.'))
  }
  const rows = await resp.json()
  if (!Array.isArray(rows)) return []
  return rows.map((row) => ({
    id: row.id,
    email: row.email || '',
    fullName: row.full_name || '',
    role: row.role === 'admin' ? 'admin' : 'user',
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
  }))
}

export async function adminUpdateUserAccess(
  session: AuthSession,
  targetUserId: string,
  updates: { isActive?: boolean; role?: 'admin' | 'user' },
): Promise<void> {
  const fresh = await refreshAccessTokenIfNeeded(session)
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/admin_update_user_access`, {
    method: 'POST',
    headers: baseHeaders(fresh.accessToken),
    body: JSON.stringify({
      target_user_id: targetUserId,
      new_is_active: updates.isActive ?? null,
      new_role: updates.role ?? null,
    }),
  })
  if (!resp.ok) throw new Error(await parseError(resp, 'Erro ao atualizar acesso.'))
}

/** Só quem está pedindo acesso (is_active = false). Leve, para checar a cada minuto. */
export async function adminListPendingUsers(session: AuthSession): Promise<UserProfile[]> {
  const fresh = await refreshAccessTokenIfNeeded(session)
  const resp = await fetch(
    `${SUPABASE_URL}/rest/v1/profiles?is_active=eq.false&select=id,email,full_name,role,is_active,created_at&order=created_at.desc`,
    { method: 'GET', headers: baseHeaders(fresh.accessToken) },
  )
  if (!resp.ok) throw new Error(await parseError(resp, 'Erro ao carregar solicitações.'))
  const rows = await resp.json()
  if (!Array.isArray(rows)) return []
  return rows.map((row) => ({
    id: row.id,
    email: row.email || '',
    fullName: row.full_name || '',
    role: row.role === 'admin' ? 'admin' : 'user',
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
  }))
}

export interface AdminCreateUserResult {
  profile: UserProfile
  /** true quando o Supabase exige confirmar o e-mail antes do primeiro login. */
  needsEmailConfirmation: boolean
}

/**
 * Cria a conta pelo cadastro público (signup) SEM trocar a sessão do admin:
 * a resposta do signup é descartada (nada é salvo) e, em seguida, o admin
 * libera o acesso e define o papel pela RPC. A senha não é guardada.
 */
export async function adminCreateUser(
  adminSession: AuthSession,
  input: { fullName: string; email: string; password: string; role: 'admin' | 'user'; isActive: boolean },
): Promise<AdminCreateUserResult> {
  const cleanEmail = input.email.trim().toLowerCase()
  const cleanName = input.fullName.trim()
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
    method: 'POST',
    headers: baseHeaders(),
    body: JSON.stringify({ email: cleanEmail, password: input.password, data: { full_name: cleanName } }),
  })
  if (!resp.ok) throw new Error(await parseError(resp, 'Não foi possível criar o usuário.'))
  const data = await resp.json()
  const user = data?.user ?? data
  const newUserId: string | undefined = user?.id
  if (!newUserId) throw new Error('Usuário criado, mas o servidor não devolveu o ID.')
  if (Array.isArray(user?.identities) && user.identities.length === 0) {
    throw new Error('Este e-mail já tem cadastro. Procure a pessoa na lista de usuários.')
  }
  const needsEmailConfirmation = !data?.access_token && !user?.email_confirmed_at && !user?.confirmed_at

  // O perfil é criado por gatilho no cadastro; tenta algumas vezes se ainda não existir.
  let lastErr: unknown = null
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await adminUpdateUserAccess(adminSession, newUserId, { isActive: input.isActive, role: input.role })
      lastErr = null
      break
    } catch (err) {
      lastErr = err
      await new Promise((r) => setTimeout(r, 700))
    }
  }
  if (lastErr) {
    throw new Error(
      'A conta foi criada, mas não consegui liberar o acesso agora. Ela aparece em "Solicitações pendentes": aprove por lá.',
    )
  }
  return {
    profile: {
      id: newUserId,
      email: cleanEmail,
      fullName: cleanName,
      role: input.role,
      isActive: input.isActive,
      createdAt: new Date().toISOString(),
    },
    needsEmailConfirmation,
  }
}

export async function adminDeleteUser(
  session: AuthSession,
  targetUserId: string,
): Promise<void> {
  const fresh = await refreshAccessTokenIfNeeded(session)
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/admin_delete_user`, {
    method: 'POST',
    headers: baseHeaders(fresh.accessToken),
    body: JSON.stringify({ target_user_id: targetUserId }),
  })
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Erro ao excluir usuário.'))
  }
}

export async function adminSetUserPassword(
  session: AuthSession,
  targetUserId: string,
  newPassword: string,
): Promise<void> {
  if (!newPassword || newPassword.length < 6) {
    throw new Error('A nova senha precisa ter pelo menos 6 caracteres.')
  }
  const fresh = await refreshAccessTokenIfNeeded(session)

  // Própria senha: usa endpoint nativo do Supabase Auth (não depende de RPC)
  if (targetUserId === fresh.userId) {
    const resp = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      method: 'PUT',
      headers: baseHeaders(fresh.accessToken),
      body: JSON.stringify({ password: newPassword }),
    })
    if (!resp.ok) {
      throw new Error(await parseError(resp, 'Erro ao alterar sua senha.'))
    }
    return
  }

  // Senha de outro usuário: usa RPC segura (SECURITY DEFINER)
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/admin_set_user_password`, {
    method: 'POST',
    headers: baseHeaders(fresh.accessToken),
    body: JSON.stringify({
      target_user_id: targetUserId,
      new_password: newPassword,
    }),
  })
  if (!resp.ok) {
    const msg = await parseError(resp, 'Erro ao alterar senha do usuário.')
    if (msg.toLowerCase().includes('admin_set_user_password') || resp.status === 404) {
      throw new Error(
        'Função admin_set_user_password ainda não criada no Supabase. Execute o SQL atualizado no SQL Editor.',
      )
    }
    throw new Error(msg)
  }
}

export async function updateMyFullName(
  session: AuthSession,
  fullName: string,
): Promise<UserProfile | null> {
  const fresh = await refreshAccessTokenIfNeeded(session)
  const cleanName = fullName.trim()
  const resp = await fetch(
    `${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(fresh.userId)}`,
    {
      method: 'PATCH',
      headers: {
        ...baseHeaders(fresh.accessToken),
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        full_name: cleanName,
        updated_at: new Date().toISOString(),
      }),
    },
  )
  if (!resp.ok) {
    throw new Error(await parseError(resp, 'Não foi possível atualizar seu nome.'))
  }
  const updatedProfile: UserProfile | null = fresh.profile
    ? { ...fresh.profile, fullName: cleanName }
    : null
  saveAuthSession({ ...fresh, profile: updatedProfile })
  return updatedProfile
}

// --- Sincronização de Finanças na Nuvem (public.finance_backups) ---

export async function uploadFinanceCloudBackup(
  session: AuthSession,
  categories: Category[],
  transactions: Transaction[],
  avatarDataUrl?: string,
  cardItems?: CreditCardItem[],
): Promise<{ syncedAt: string }> {
  const fresh = await refreshAccessTokenIfNeeded(session)
  const nowIso = new Date().toISOString()
  const payload: FinanceCloudPayload = {
    version: 3,
    updatedAt: nowIso,
    categories,
    transactions,
    cardItems: cardItems ?? [],
    avatarDataUrl: avatarDataUrl || undefined,
  }

  const resp = await fetchWithTimeout(
    `${SUPABASE_URL}/rest/v1/finance_backups?on_conflict=user_id`,
    {
      method: 'POST',
      headers: {
        ...baseHeaders(fresh.accessToken),
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        user_id: fresh.userId,
        payload,
        updated_at: nowIso,
      }),
    },
    10000,
  )
  if (!resp.ok) {
    throw new Error(
      await parseError(resp, 'Não foi possível sincronizar os dados na nuvem.'),
    )
  }
  setLastCloudSyncAt(nowIso)
  return { syncedAt: nowIso }
}

export async function downloadFinanceCloudBackup(
  session: AuthSession,
): Promise<{ found: boolean; updatedAt: string | null; payload: FinanceCloudPayload | null }> {
  const fresh = await refreshAccessTokenIfNeeded(session)
  const resp = await fetchWithTimeout(
    `${SUPABASE_URL}/rest/v1/finance_backups?user_id=eq.${encodeURIComponent(
      fresh.userId,
    )}&select=payload,updated_at`,
    {
      method: 'GET',
      headers: baseHeaders(fresh.accessToken),
    },
    9000,
  )
  if (!resp.ok) {
    throw new Error(
      await parseError(resp, 'Não foi possível consultar os dados na nuvem.'),
    )
  }
  const rows = await resp.json()
  if (!Array.isArray(rows) || rows.length === 0 || !rows[0]?.payload) {
    return { found: false, updatedAt: null, payload: null }
  }
  const payload = rows[0].payload as FinanceCloudPayload
  if (!Array.isArray(payload.transactions) || !Array.isArray(payload.categories)) {
    return { found: false, updatedAt: null, payload: null }
  }
  const updatedAt = rows[0].updated_at || payload.updatedAt || new Date().toISOString()
  setLastCloudSyncAt(updatedAt)
  return { found: true, updatedAt, payload }
}

// --- Sincronização segura (mesclagem em 3 vias, igual ao APK) ---

// Último estado sincronizado com a nuvem (base da mesclagem), por usuário.
const SYNC_BASE_PREFIX = 'swr_financas_sync_base_v1_'

export function loadFinanceSyncBase(userId: string): {
  snapshot: FinanceCloudPayload | null
  remoteUpdatedAt: string | null
} {
  try {
    const raw = localStorage.getItem(SYNC_BASE_PREFIX + userId)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && parsed.snapshot && Array.isArray(parsed.snapshot.transactions)) {
        return { snapshot: parsed.snapshot, remoteUpdatedAt: parsed.remoteUpdatedAt ?? null }
      }
    }
  } catch {
    // ignore
  }
  return { snapshot: null, remoteUpdatedAt: null }
}

export function saveFinanceSyncBase(
  userId: string,
  snapshot: FinanceCloudPayload,
  remoteUpdatedAt: string | null,
): void {
  try {
    localStorage.setItem(SYNC_BASE_PREFIX + userId, JSON.stringify({ snapshot, remoteUpdatedAt }))
  } catch {
    // sem espaço: a próxima sincronização faz união (não perde dados)
    localStorage.removeItem(SYNC_BASE_PREFIX + userId)
  }
}

/** Só a data do backup na nuvem. undefined = não existe backup. */
export async function getFinanceCloudUpdatedAt(
  session: AuthSession,
): Promise<string | null | undefined> {
  const fresh = await refreshAccessTokenIfNeeded(session)
  const resp = await fetchWithTimeout(
    `${SUPABASE_URL}/rest/v1/finance_backups?user_id=eq.${encodeURIComponent(
      fresh.userId,
    )}&select=updated_at`,
    { method: 'GET', headers: baseHeaders(fresh.accessToken) },
    9000,
  )
  if (!resp.ok) throw new Error(await parseError(resp, 'Não foi possível consultar a nuvem.'))
  const rows = await resp.json()
  if (!Array.isArray(rows) || rows.length === 0) return undefined
  return rows[0]?.updated_at ?? null
}

/**
 * Grava o backup SÓ se a nuvem ainda estiver como da última leitura
 * (expectedUpdatedAt). null = criar a linha. ok=false = outro aparelho gravou antes.
 */
export async function putFinanceCloudBackup(
  session: AuthSession,
  snapshot: FinanceCloudPayload,
  expectedUpdatedAt: string | null,
): Promise<{ ok: boolean; updatedAt: string | null }> {
  const fresh = await refreshAccessTokenIfNeeded(session)
  const nowIso = new Date().toISOString()
  const payload: FinanceCloudPayload = { ...snapshot, version: snapshot.version || 3, updatedAt: nowIso }
  const headers = { ...baseHeaders(fresh.accessToken), Prefer: 'return=representation' }
  const byUser = `${SUPABASE_URL}/rest/v1/finance_backups?user_id=eq.${encodeURIComponent(fresh.userId)}`
  let resp: Response
  if (expectedUpdatedAt === null) {
    resp = await fetchWithTimeout(
      `${SUPABASE_URL}/rest/v1/finance_backups?select=updated_at`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ user_id: fresh.userId, payload, updated_at: nowIso }),
      },
      15000,
    )
    if (resp.status === 409) return { ok: false, updatedAt: null }
  } else {
    resp = await fetchWithTimeout(
      `${byUser}&updated_at=eq.${encodeURIComponent(expectedUpdatedAt)}&select=updated_at`,
      { method: 'PATCH', headers, body: JSON.stringify({ payload, updated_at: nowIso }) },
      15000,
    )
  }
  if (!resp.ok) throw new Error(await parseError(resp, 'Não foi possível sincronizar os dados na nuvem.'))
  let rows = await resp.json()
  if ((!Array.isArray(rows) || rows.length === 0) && expectedUpdatedAt !== null) {
    // 0 linhas: ou outro aparelho gravou (conflito), ou o filtro de data não
    // casou pelo formato. Se a nuvem continua na data esperada, grava sem filtro.
    const current = await getFinanceCloudUpdatedAt(fresh)
    if (current !== expectedUpdatedAt) return { ok: false, updatedAt: null }
    const retry = await fetchWithTimeout(
      `${byUser}&select=updated_at`,
      { method: 'PATCH', headers, body: JSON.stringify({ payload, updated_at: nowIso }) },
      15000,
    )
    if (!retry.ok) throw new Error(await parseError(retry, 'Não foi possível sincronizar os dados na nuvem.'))
    rows = await retry.json()
  }
  if (!Array.isArray(rows) || rows.length === 0) return { ok: false, updatedAt: null }
  const updatedAt = rows[0]?.updated_at ?? nowIso
  setLastCloudSyncAt(updatedAt)
  return { ok: true, updatedAt }
}

// --- IA (Gemini) pelo servidor: a chave nunca fica no navegador ---

export interface AiKeyStatus {
  hasOwnKey: boolean
  last4: string | null
}

function toAiKeyStatus(data: unknown): AiKeyStatus {
  const obj = (data ?? {}) as { has_own_key?: unknown; last4?: unknown }
  return {
    hasOwnKey: obj.has_own_key === true,
    last4: typeof obj.last4 === 'string' && obj.last4 ? obj.last4 : null,
  }
}

async function callRpc(session: AuthSession, fn: string, body: unknown, fallback: string) {
  const fresh = await refreshAccessTokenIfNeeded(session)
  const resp = await fetchWithTimeout(
    `${SUPABASE_URL}/rest/v1/rpc/${fn}`,
    {
      method: 'POST',
      headers: baseHeaders(fresh.accessToken),
      body: JSON.stringify(body ?? {}),
    },
    10000,
  )
  if (!resp.ok) throw new Error(await parseError(resp, fallback))
  return resp.json()
}

export async function getMyAiKeyStatus(session: AuthSession): Promise<AiKeyStatus> {
  return toAiKeyStatus(
    await callRpc(session, 'get_my_ai_key_status', {}, 'Erro ao consultar a chave da IA.'),
  )
}

export async function setMyGeminiKey(session: AuthSession, key: string): Promise<AiKeyStatus> {
  return toAiKeyStatus(
    await callRpc(session, 'set_my_gemini_key', { p_key: key.trim() }, 'Erro ao salvar a chave.'),
  )
}

export async function clearMyGeminiKey(session: AuthSession): Promise<AiKeyStatus> {
  return toAiKeyStatus(
    await callRpc(session, 'clear_my_gemini_key', {}, 'Erro ao remover a chave.'),
  )
}

/** Chama o Gemini pela Edge Function gemini-proxy. Devolve a resposta crua (status do Google). */
export async function callGeminiProxy(body: Record<string, unknown>): Promise<Response> {
  const stored = getStoredAuthSession()
  if (!stored) {
    throw new Error('Entre com sua conta para usar a IA.')
  }
  const fresh = await refreshAccessTokenIfNeeded(stored)
  try {
    return await fetch(`${SUPABASE_URL}/functions/v1/gemini-proxy`, {
      method: 'POST',
      headers: baseHeaders(fresh.accessToken),
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error('Sem conexão com o servidor de IA no momento.')
  }
}

/**
 * Chama a Edge Function pluggy-proxy (Meu Pluggy / Open Finance).
 * As chaves da Pluggy ficam só no servidor; aqui vai apenas o token do usuário.
 */
export async function callPluggyProxy<T>(body: Record<string, unknown>): Promise<T> {
  const stored = getStoredAuthSession()
  if (!stored) {
    throw new Error('Entre com sua conta para puxar os dados do banco.')
  }
  const fresh = await refreshAccessTokenIfNeeded(stored)
  let resp: Response
  try {
    resp = await fetchWithTimeout(
      `${SUPABASE_URL}/functions/v1/pluggy-proxy`,
      {
        method: 'POST',
        headers: baseHeaders(fresh.accessToken),
        body: JSON.stringify(body),
      },
      60000,
      0,
    )
  } catch {
    throw new Error('Sem conexão com o servidor no momento.')
  }
  if (!resp.ok) {
    let detail = ''
    try {
      const data = await resp.json()
      detail = typeof data?.error?.message === 'string' ? data.error.message : ''
    } catch {
      // ignore
    }
    if (resp.status === 401) throw new Error('Sessão expirada. Entre novamente.')
    if (resp.status === 404 && !detail) {
      throw new Error('A função pluggy-proxy ainda não foi publicada no Supabase.')
    }
    throw new Error(detail || `Erro HTTP ${resp.status} ao falar com o banco.`)
  }
  return (await resp.json()) as T
}
