import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchAllCheckingAsImport, fetchBankAccounts, isBankAccount } from '../services/bankSyncService'
import { isAiAvailable, refineCategoriesWithGemini } from '../services/geminiService'
import { applyCategoryRules, type ParsedImportItem } from '../services/importParser'
import {
  AUTO_SYNC_INTERVAL_MS,
  addDismissed,
  mergePending,
  parsePendingState,
  prunePending,
  shouldAutoSync,
  syncWindow,
  type BankPendingState,
} from '../logic/bankAutoSync'
import type { Category, CategoryRule, CreditCardItem, Transaction } from '../types/finance'

/** Só neste aparelho: não vai para a nuvem nem para o backup. */
const PENDING_KEY = 'swr_financas_bank_pending_v1'

function loadState(): BankPendingState<ParsedImportItem> {
  try {
    return parsePendingState<ParsedImportItem>(localStorage.getItem(PENDING_KEY))
  } catch {
    return parsePendingState<ParsedImportItem>(null)
  }
}

function saveState(state: BankPendingState<ParsedImportItem>) {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(state))
  } catch {
    // sem espaço: a fila fica só em memória até a próxima
  }
}

interface Options {
  enabled: boolean
  bankLastSync: string | null
  categories: Category[]
  categoryRules: CategoryRule[]
  transactions: Transaction[]
  cardItems: CreditCardItem[]
}

/**
 * Busca sozinho, ao abrir e a cada 30 min com a aba visível, os lançamentos
 * novos das contas correntes e guarda numa fila para você revisar. Não importa
 * nada: o Painel mostra o aviso e o botão Revisar abre o importador com a fila.
 */
export function useBankAutoSync({
  enabled,
  bankLastSync,
  categories,
  categoryRules,
  transactions,
  cardItems,
}: Options) {
  const [state, setState] = useState(loadState)
  const [failed, setFailed] = useState(false)
  const stateRef = useRef(state)
  const runningRef = useRef(false)

  const importedIds = useMemo(() => {
    const ids = new Set<string>()
    for (const t of transactions) if (t.externalId) ids.add(t.externalId)
    for (const c of cardItems) if (c.externalId) ids.add(c.externalId)
    return ids
  }, [transactions, cardItems])

  // Valores atuais para a busca, sem reiniciar o timer a cada mudança.
  const latestRef = useRef({ bankLastSync, categories, categoryRules, importedIds })
  useEffect(() => {
    latestRef.current = { bankLastSync, categories, categoryRules, importedIds }
  }, [bankLastSync, categories, categoryRules, importedIds])

  const update = useCallback(
    (fn: (prev: BankPendingState<ParsedImportItem>) => BankPendingState<ParsedImportItem>) => {
      const next = fn(stateRef.current)
      if (next === stateRef.current) return
      stateRef.current = next
      saveState(next)
      setState(next)
    },
    [],
  )

  // Importado (aqui ou em outro aparelho) sai da fila.
  useEffect(() => {
    update((prev) => {
      const items = prunePending(prev.items, importedIds)
      return items === prev.items ? prev : { ...prev, items }
    })
  }, [importedIds, update])

  const runSync = useCallback(async () => {
    if (runningRef.current) return
    if (!shouldAutoSync(stateRef.current.lastAttemptAt, Date.now())) return
    runningRef.current = true
    update((prev) => ({ ...prev, lastAttemptAt: Date.now() }))
    try {
      const { accounts } = await fetchBankAccounts()
      if (!accounts.some(isBankAccount)) return
      const { bankLastSync: last, categories: cats } = latestRef.current
      const { from, to } = syncWindow(last)
      const { items: found } = await fetchAllCheckingAsImport(accounts, from, to, cats)

      // Só o que é novidade passa pela IA e pelas regras.
      const { importedIds: imported, categoryRules: rules } = latestRef.current
      const known = new Set<string>(imported)
      for (const id of stateRef.current.dismissed) known.add(id)
      for (const i of stateRef.current.items) if (i.externalId) known.add(i.externalId)
      let fresh = found.filter((i) => i.externalId && !known.has(i.externalId))
      if (fresh.length > 0 && isAiAvailable()) {
        try {
          fresh = await refineCategoriesWithGemini(fresh, cats)
        } catch {
          // fica a categoria por palavra-chave
        }
      }
      fresh = applyCategoryRules(fresh, rules, cats)

      update((prev) => {
        const { items, added } = mergePending(
          prev.items,
          fresh,
          latestRef.current.importedIds,
          prev.dismissed,
        )
        return added === 0 && items.length === prev.items.length ? prev : { ...prev, items }
      })
      setFailed(false)
    } catch {
      // Sem rede ou consentimento vencido: tenta no próximo ciclo, sem alert.
      setFailed(true)
    } finally {
      runningRef.current = false
    }
  }, [update])

  useEffect(() => {
    if (!enabled) return
    const tryRun = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      void runSync()
    }
    tryRun()
    const timer = window.setInterval(tryRun, AUTO_SYNC_INTERVAL_MS)
    document.addEventListener('visibilitychange', tryRun)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tryRun)
    }
  }, [enabled, runSync])

  /** Revisados no importador (importados ou não): saem da fila e não voltam. */
  const resolve = useCallback(
    (ids: string[]) => {
      const valid = ids.filter(Boolean)
      if (valid.length === 0) return
      update((prev) => ({
        ...prev,
        items: prunePending(prev.items, valid),
        dismissed: addDismissed(prev.dismissed, valid),
      }))
    },
    [update],
  )

  /** Botão Dispensar: esvazia a fila sem importar. */
  const dismissAll = useCallback(() => {
    update((prev) => ({
      ...prev,
      items: [],
      dismissed: addDismissed(
        prev.dismissed,
        prev.items.map((i) => i.externalId ?? ''),
      ),
    }))
  }, [update])

  return {
    pending: enabled ? state.items : [],
    failed: enabled && failed,
    resolve,
    dismissAll,
  }
}
