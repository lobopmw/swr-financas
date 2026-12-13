import { useCallback, useEffect, useRef, useState } from 'react'
import { adminListPendingUsers, type AuthSession, type UserProfile } from '../services/supabaseService'

/**
 * Solicitações de acesso pendentes (só para admin). Confere a cada 60 s com a
 * aba visível e chama onNew quando aparece alguém que ainda não tinha sido visto.
 */
export function usePendingUsers(
  session: AuthSession | null,
  isAdmin: boolean,
  onNew?: (newOnes: UserProfile[]) => void,
) {
  const [pending, setPending] = useState<UserProfile[]>([])
  const seenRef = useRef<Set<string> | null>(null)
  const onNewRef = useRef(onNew)
  onNewRef.current = onNew

  /** silent: atualiza sem avisar (ex.: depois que o próprio admin mexeu na lista). */
  const refresh = useCallback(async (silent = false) => {
    if (!session || !isAdmin) return
    try {
      const list = await adminListPendingUsers(session)
      setPending(list)
      if (seenRef.current && !silent) {
        const fresh = list.filter((u) => !seenRef.current!.has(u.id))
        if (fresh.length > 0) onNewRef.current?.(fresh)
      }
      seenRef.current = new Set(list.map((u) => u.id))
    } catch {
      // sem rede: tenta no próximo ciclo
    }
  }, [session, isAdmin])

  useEffect(() => {
    if (!session || !isAdmin) {
      setPending([])
      seenRef.current = null
      return
    }
    void refresh(true)
    const tick = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    const interval = window.setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [session, isAdmin, refresh])

  const refreshPending = useCallback(() => refresh(true), [refresh])
  return { pending, pendingCount: pending.length, refreshPending }
}
