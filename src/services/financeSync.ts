// Sincronização do SWR Finanças entre aparelhos (web e APK).
// ARQUIVO IDÊNTICO nos dois projetos: swr-financas/src/services/financeSync.ts
// e swr-financas-mobile/src/services/financeSync.ts. Sem imports, para rodar
// em qualquer lugar (inclusive nos testes com `node`).
//
// Mesmo padrão do SWR Compras: mesclagem em 3 vias. "base" é o último estado
// que este aparelho sabe que estava na nuvem; "local" é o estado atual do
// aparelho; "remote" é o que está na nuvem agora. Para cada lançamento, item
// de fatura e categoria (pelo id):
//   - mudou só de um lado  -> fica a mudança;
//   - foi apagado de um lado e o outro não mexeu -> apaga;
//   - foi apagado de um lado e editado no outro -> mantém a edição;
//   - editado nos dois lados de forma diferente -> vence o deste aparelho.
// Sem base (primeira sincronização neste aparelho/navegador): adota a nuvem
// como está, igual o web sempre fez ao abrir (a nuvem é a fonte da verdade).
// A gravação na nuvem é condicional: só grava se ninguém gravou depois da
// última leitura; senão baixa de novo e mescla (nada se perde).

export interface FinanceSnapshot {
  version: number
  updatedAt: string
  categories: Array<{ id: string } & Record<string, unknown>>
  transactions: Array<{ id: string } & Record<string, unknown>>
  cardItems?: Array<{ id: string } & Record<string, unknown>>
  cardSummaries?: Array<{ id: string } & Record<string, unknown>>
  debts?: Array<{ id: string } & Record<string, unknown>>
  goals?: Array<{ id: string } & Record<string, unknown>>
  notes?: Array<{ id: string } & Record<string, unknown>>
  categoryRules?: Array<{ id: string } & Record<string, unknown>>
  avatarDataUrl?: string
}

type Rec = { id: string } & Record<string, unknown>

function stable(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value ?? null)
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stable(obj[k])}`).join(',')}}`
}

function toMap(list: Rec[] | undefined | null): Map<string, Rec> {
  const m = new Map<string, Rec>()
  for (const r of Array.isArray(list) ? list : []) {
    if (r && typeof r.id === 'string' && r.id) m.set(r.id, r)
  }
  return m
}

function same(a: Rec | undefined, b: Rec | undefined): boolean {
  if (!a || !b) return !a && !b
  return stable(a) === stable(b)
}

function merge3(
  base: Rec[] | null,
  local: Rec[],
  remote: Rec[],
): Rec[] {
  const mb = base ? toMap(base) : null
  const ml = toMap(local)
  const mr = toMap(remote)
  const out = new Map<string, Rec>()

  // Ordem: a do aparelho primeiro, depois o que só existe na nuvem.
  const keys: string[] = []
  const seen = new Set<string>()
  for (const k of [...ml.keys(), ...mr.keys()]) {
    if (!seen.has(k)) {
      seen.add(k)
      keys.push(k)
    }
  }

  for (const k of keys) {
    const l = ml.get(k)
    const r = mr.get(k)
    if (!mb) {
      // Sem base: união; conflito -> nuvem.
      const pick = r ?? l
      if (pick) out.set(k, pick)
      continue
    }
    const b = mb.get(k)
    let pick: Rec | undefined
    if (same(l, b)) pick = r // só a nuvem mudou (ou nada mudou)
    else if (same(r, b)) pick = l // só o aparelho mudou
    else if (!l) pick = r // apagado aqui, editado lá: mantém a edição
    else if (!r) pick = l // apagado lá, editado aqui: mantém a edição
    else pick = l // editado nos dois: vence o deste aparelho
    if (pick) out.set(k, pick)
  }
  return [...out.values()]
}

function normalize(snap: FinanceSnapshot | null | undefined) {
  if (!snap) return null
  return {
    categories: Array.isArray(snap.categories) ? snap.categories : [],
    transactions: Array.isArray(snap.transactions) ? snap.transactions : [],
    cardItems: Array.isArray(snap.cardItems) ? snap.cardItems : [],
    cardSummaries: Array.isArray(snap.cardSummaries) ? snap.cardSummaries : [],
    debts: Array.isArray(snap.debts) ? snap.debts : [],
    goals: Array.isArray(snap.goals) ? snap.goals : [],
    notes: Array.isArray(snap.notes) ? snap.notes : [],
    categoryRules: Array.isArray(snap.categoryRules) ? snap.categoryRules : [],
    avatar: snap.avatarDataUrl || '',
  }
}

/** Conteúdo canônico (sem datas de exportação), para comparar snapshots. */
export function financeFingerprint(snap: FinanceSnapshot | null | undefined): string {
  const n = normalize(snap)
  if (!n) return ''
  const sorted = (list: Rec[]) =>
    [...toMap(list).entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, v]) => v)
  return stable({
    c: sorted(n.categories),
    t: sorted(n.transactions),
    i: sorted(n.cardItems),
    s: sorted(n.cardSummaries),
    d: sorted(n.debts),
    g: sorted(n.goals),
    n: sorted(n.notes),
    r: sorted(n.categoryRules),
    a: n.avatar,
  })
}

export function isEmptyFinanceSnapshot(snap: FinanceSnapshot | null | undefined): boolean {
  const n = normalize(snap)
  return (
    !n ||
    (n.transactions.length === 0 &&
      n.cardItems.length === 0 &&
      n.cardSummaries.length === 0 &&
      n.debts.length === 0 &&
      n.goals.length === 0 &&
      n.notes.length === 0)
  )
}

export interface FinanceMergeResult {
  snapshot: FinanceSnapshot
  changedLocal: boolean
  changedRemote: boolean
}

export function mergeFinanceSnapshots(
  base: FinanceSnapshot | null,
  local: FinanceSnapshot,
  remote: FinanceSnapshot,
): FinanceMergeResult {
  const nb = normalize(base)
  const nl = normalize(local)!
  const nr = normalize(remote)!

  let avatar: string
  if (!nb) avatar = nr.avatar || nl.avatar
  else if (nl.avatar === nb.avatar) avatar = nr.avatar
  else avatar = nl.avatar

  const snapshot: FinanceSnapshot = {
    version: Math.max(local.version || 3, remote.version || 3),
    updatedAt: new Date().toISOString(),
    categories: merge3(nb?.categories ?? null, nl.categories, nr.categories),
    transactions: merge3(nb?.transactions ?? null, nl.transactions, nr.transactions),
    cardItems: merge3(nb?.cardItems ?? null, nl.cardItems, nr.cardItems),
    cardSummaries: merge3(nb?.cardSummaries ?? null, nl.cardSummaries, nr.cardSummaries),
    debts: merge3(nb?.debts ?? null, nl.debts, nr.debts),
    goals: merge3(nb?.goals ?? null, nl.goals, nr.goals),
    notes: merge3(nb?.notes ?? null, nl.notes, nr.notes),
    // APK antigo grava a nuvem sem a coleção: não é "apagou tudo", é "não conhece". Mantém as do aparelho.
    categoryRules: Array.isArray(remote.categoryRules)
      ? merge3(nb?.categoryRules ?? null, nl.categoryRules, nr.categoryRules)
      : nl.categoryRules,
    avatarDataUrl: avatar || undefined,
  }
  // Categorias nunca ficam vazias (o app precisa delas para lançar).
  if (snapshot.categories.length === 0) {
    snapshot.categories = nl.categories.length ? nl.categories : nr.categories
  }
  const fp = financeFingerprint(snapshot)
  return {
    snapshot,
    changedLocal: fp !== financeFingerprint(local),
    changedRemote: fp !== financeFingerprint(remote),
  }
}

// ---------------------------------------------------------------------------
// Motor de sincronização (igual no web e no APK; rede e armazenamento vêm de
// fora, por FinanceSyncIO).

export interface FinanceRemote {
  exists: boolean
  updatedAt: string | null
  snapshot: FinanceSnapshot | null
}

export interface FinanceSyncIO {
  /** Só a data da nuvem (barato). undefined = não existe backup na nuvem. */
  getRemoteUpdatedAt(): Promise<string | null | undefined>
  getRemote(): Promise<FinanceRemote>
  /** Grava SÓ se a nuvem ainda estiver em expectedUpdatedAt (null = criar). ok=false = conflito. */
  putRemote(
    snapshot: FinanceSnapshot,
    expectedUpdatedAt: string | null,
  ): Promise<{ ok: boolean; updatedAt: string | null }>
  getLocal(): Promise<FinanceSnapshot>
  /** Aplica no aparelho SÓ se o estado local ainda for o mesmo (impressão digital). */
  applyLocal(snapshot: FinanceSnapshot, expectedLocalFingerprint: string): Promise<boolean>
  getBase(): Promise<{ snapshot: FinanceSnapshot | null; remoteUpdatedAt: string | null }>
  setBase(snapshot: FinanceSnapshot, remoteUpdatedAt: string | null): Promise<void>
}

export interface FinanceSyncOutcome {
  pulled: boolean
  pushed: boolean
  remoteUpdatedAt: string | null
}

export async function runFinanceSync(
  io: FinanceSyncIO,
  maxAttempts = 3,
): Promise<FinanceSyncOutcome> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const base = await io.getBase()
    const local = await io.getLocal()
    const localFp = financeFingerprint(local)

    // Caminho rápido: nuvem igual à última vista e nada mudou aqui.
    const meta = await io.getRemoteUpdatedAt()
    if (
      base.snapshot &&
      meta &&
      meta === base.remoteUpdatedAt &&
      localFp === financeFingerprint(base.snapshot)
    ) {
      return { pulled: false, pushed: false, remoteUpdatedAt: meta }
    }

    const remote = await io.getRemote()
    if (!remote.exists || !remote.snapshot) {
      const res = await io.putRemote(local, null)
      if (!res.ok) continue
      await io.setBase(local, res.updatedAt)
      return { pulled: false, pushed: true, remoteUpdatedAt: res.updatedAt }
    }

    // Primeira vez neste aparelho: adota a nuvem como está.
    if (!base.snapshot) {
      const adopted = { ...remote.snapshot }
      if (financeFingerprint(adopted) !== localFp) {
        const applied = await io.applyLocal(adopted, localFp)
        if (!applied) continue
      }
      await io.setBase(adopted, remote.updatedAt)
      return { pulled: true, pushed: false, remoteUpdatedAt: remote.updatedAt }
    }

    const merged = mergeFinanceSnapshots(base.snapshot, local, remote.snapshot)
    let remoteUpdatedAt = remote.updatedAt
    if (merged.changedRemote) {
      const res = await io.putRemote(merged.snapshot, remote.updatedAt)
      if (!res.ok) continue // outro aparelho gravou antes: baixa de novo e mescla
      remoteUpdatedAt = res.updatedAt
    }
    if (merged.changedLocal) {
      const applied = await io.applyLocal(merged.snapshot, localFp)
      if (!applied) continue // mudou algo aqui durante a sincronização: refaz
    }
    await io.setBase(merged.snapshot, remoteUpdatedAt)
    return { pulled: merged.changedLocal, pushed: merged.changedRemote, remoteUpdatedAt }
  }
  throw new Error('Não foi possível sincronizar agora (conflitos seguidos). Tente de novo.')
}
