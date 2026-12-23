import { useState } from 'react'
import { parseHiddenCards } from '../logic/cardLimits'

/** Cartões ocultos no bloco de limite: só neste aparelho, fora da nuvem. Igual no web e no APK. */
const HIDDEN_CARDS_KEY = 'swr_financas_bank_hidden_cards_v1'

function load(): string[] {
  try {
    return parseHiddenCards(localStorage.getItem(HIDDEN_CARDS_KEY))
  } catch {
    return []
  }
}

export function useHiddenCards() {
  const [hiddenKeys, setHiddenKeys] = useState(load)

  function save(next: string[]) {
    try {
      localStorage.setItem(HIDDEN_CARDS_KEY, JSON.stringify(next))
    } catch {
      // fica só em memória
    }
    setHiddenKeys(next)
  }

  return {
    hiddenKeys,
    hide: (key: string) => save([...hiddenKeys.filter((k) => k !== key), key]),
    showAll: () => save([]),
  }
}
