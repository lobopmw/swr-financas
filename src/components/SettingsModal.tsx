import { ExternalLink, Eye, EyeOff, KeyRound, Loader2, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  type AiKeyStatus,
  type AuthSession,
  clearMyGeminiKey,
  getMyAiKeyStatus,
  setMyGeminiKey,
} from '../services/supabaseService'

interface SettingsModalProps {
  isOpen: boolean
  onClose: () => void
  session: AuthSession | null
  onMessage: (message: string) => void
}

export function SettingsModal({ isOpen, onClose, session, onMessage }: SettingsModalProps) {
  const [apiKey, setApiKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [status, setStatus] = useState<AiKeyStatus | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const canUse = Boolean(session && session.profile?.isActive)

  useEffect(() => {
    if (!isOpen) return
    setApiKey('')
    setShowKey(false)
    setError('')
    setStatus(null)
    if (!session || !session.profile?.isActive) return
    let cancelled = false
    setLoading(true)
    getMyAiKeyStatus(session)
      .then((s) => {
        if (!cancelled) setStatus(s)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Erro ao consultar a chave.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [isOpen, session])

  if (!isOpen) return null

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!session || !apiKey.trim()) return
    setSaving(true)
    setError('')
    try {
      const next = await setMyGeminiKey(session, apiKey)
      setStatus(next)
      setApiKey('')
      onMessage('Sua chave Gemini foi salva no servidor.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar a chave.')
    } finally {
      setSaving(false)
    }
  }

  async function handleRemove() {
    if (!session) return
    setSaving(true)
    setError('')
    try {
      const next = await clearMyGeminiKey(session)
      setStatus(next)
      onMessage('Sua chave foi removida. Voltando a usar a chave compartilhada.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao remover a chave.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-2xl bg-white p-6 shadow-2xl dark:border dark:border-slate-800 dark:bg-[#0d1424] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-500">
              <KeyRound className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Configurações de IA
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Gemini para ler PDFs, boletos e categorizar extratos
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!canUse ? (
          <p className="rounded-xl bg-amber-500/10 px-3.5 py-3 text-sm text-amber-700 dark:text-amber-300">
            Entre com uma conta aprovada para usar a IA.
          </p>
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="rounded-xl border border-slate-200 px-3.5 py-3 text-sm dark:border-slate-700">
              {loading ? (
                <span className="inline-flex items-center gap-2 text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" /> Consultando...
                </span>
              ) : status?.hasOwnKey ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-800 dark:text-slate-100">
                    Sua chave ••••{status.last4 ?? ''}
                  </span>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleRemove}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remover
                  </button>
                </div>
              ) : (
                <span className="font-medium text-slate-800 dark:text-slate-100">
                  Usando a chave compartilhada
                </span>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                {status?.hasOwnKey ? 'Trocar sua chave Gemini' : 'Sua chave Gemini (opcional)'}
              </label>
              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="AIzaSy..."
                  autoComplete="off"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  className="absolute right-2.5 top-2.5 rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                Opcional. Sua chave fica guardada no servidor e não volta para este aparelho.
                Você pode gerar uma chave gratuita no{' '}
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 font-semibold text-indigo-500 hover:underline"
                >
                  Google AI Studio
                  <ExternalLink className="h-3 w-3" />
                </a>
                .
              </p>
            </div>

            {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Fechar
              </button>
              <button
                type="submit"
                disabled={saving || !apiKey.trim()}
                className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
              >
                {saving ? 'Salvando...' : 'Salvar chave'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
