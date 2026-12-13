import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Compass,
  Loader2,
  Mic,
  MicOff,
  Pencil,
  PlusCircle,
  RotateCcw,
  Send,
  Settings,
  Sparkles,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  askFinanceAssistant,
  type AssistantAction,
  type AssistantChatTurn,
} from '../services/aiAssistantService'
import type { Category, CreditCardItem, Transaction } from '../types/finance'
import { formatCurrency, formatMonthLabel, getTransactionMonthKey } from '../utils/format'

export interface AssistantUndoSnapshot {
  transactions: Transaction[]
  cardItems: CreditCardItem[]
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  actions?: AssistantAction[]
  actionStatus?: 'pending' | 'executed' | 'cancelled' | 'undone'
  executionNote?: string
  undoSnapshot?: AssistantUndoSnapshot
  error?: boolean
}

interface AiAssistantDrawerProps {
  isOpen: boolean
  hasGeminiKey: boolean
  currentMonthKey: string
  activeView: 'dashboard' | 'card_statement'
  categories: Category[]
  transactions: Transaction[]
  cardItems: CreditCardItem[]
  onClose: () => void
  onOpenSettings: () => void
  onExecuteActions: (actions: AssistantAction[]) => {
    summary: string
    snapshot: AssistantUndoSnapshot
  }
  onRestoreSnapshot: (snapshot: AssistantUndoSnapshot) => void
}

interface SpeechRecognitionEventLike {
  results: {
    length: number
    [index: number]: {
      isFinal: boolean
      0: { transcript: string }
    }
  }
}

interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  continuous: boolean
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null
  onerror: ((ev: { error?: string }) => void) | null
  onend: (() => void) | null
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as Record<string, unknown>
  const ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
  return typeof ctor === 'function' ? (ctor as new () => SpeechRecognitionLike) : null
}

const SUGGESTIONS = [
  'Quais lançamentos repetidos ou errados existem ao longo de 2027?',
  'Apague o lançamento "Plano de Saúde ALLCARE - Dez 2026" de todos os meses de 2027',
  'Quanto ainda falta pagar neste mês?',
  'Mude o valor da Mesada Alice para R$ 2.000 em todos os meses de 2027',
]

export function AiAssistantDrawer({
  isOpen,
  hasGeminiKey,
  currentMonthKey,
  activeView,
  categories,
  transactions,
  cardItems,
  onClose,
  onOpenSettings,
  onExecuteActions,
  onRestoreSnapshot,
}: AiAssistantDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [voiceError, setVoiceError] = useState<string | null>(null)
  const [speakReplies, setSpeakReplies] = useState(false)

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const transcriptRef = useRef('')
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), [])
  const txMap = useMemo(() => new Map(transactions.map((t) => [t.id, t])), [transactions])
  const cardMap = useMemo(() => new Map(cardItems.map((c) => [c.id, c])), [cardItems])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  useEffect(() => {
    if (!isOpen) {
      stopListening()
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    } else {
      window.setTimeout(() => inputRef.current?.focus(), 120)
    }
  }, [isOpen])

  function speakText(text: string) {
    if (!speakReplies || typeof window === 'undefined' || !('speechSynthesis' in window)) return
    try {
      window.speechSynthesis.cancel()
      const utter = new SpeechSynthesisUtterance(text.replace(/[*_`#]/g, ''))
      utter.lang = 'pt-BR'
      utter.rate = 1.05
      window.speechSynthesis.speak(utter)
    } catch {
      // ignore
    }
  }

  function stopListening() {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch {
        // ignore
      }
      recognitionRef.current = null
    }
    setIsListening(false)
  }

  function toggleVoice() {
    setVoiceError(null)
    if (isListening) {
      stopListening()
      return
    }

    const Ctor = getSpeechRecognitionCtor()
    if (!Ctor) {
      setVoiceError('Seu navegador não suporta reconhecimento de voz. Use Chrome ou Edge.')
      return
    }

    try {
      const rec = new Ctor()
      rec.lang = 'pt-BR'
      rec.interimResults = true
      rec.continuous = false
      transcriptRef.current = ''

      rec.onresult = (ev) => {
        let full = ''
        for (let i = 0; i < ev.results.length; i++) {
          full += ev.results[i][0].transcript
        }
        transcriptRef.current = full.trim()
        setInput(full.trim())
      }

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed') {
          setVoiceError('Permissão do microfone negada. Libere o microfone no navegador.')
        } else if (ev.error && ev.error !== 'no-speech' && ev.error !== 'aborted') {
          setVoiceError(`Erro no microfone: ${ev.error}`)
        }
        setIsListening(false)
        recognitionRef.current = null
      }

      rec.onend = () => {
        setIsListening(false)
        recognitionRef.current = null
        const spoken = transcriptRef.current.trim()
        transcriptRef.current = ''
        if (spoken) {
          void handleSend(spoken)
        }
      }

      recognitionRef.current = rec
      setIsListening(true)
      rec.start()
    } catch {
      setVoiceError('Não foi possível iniciar o microfone.')
      setIsListening(false)
    }
  }

  async function handleSend(overrideText?: string) {
    const text = (overrideText ?? input).trim()
    if (!text || loading) return

    setVoiceError(null)
    setInput('')

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      text,
    }

    const history: AssistantChatTurn[] = messages
      .filter((m) => !m.error)
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }))

    setMessages((prev) => [...prev, userMsg])
    setLoading(true)

    try {
      const res = await askFinanceAssistant(text, history, {
        currentMonthKey,
        activeView,
        categories,
        transactions,
        cardItems,
      })

      const isOnlyNavigation =
        res.actions.length > 0 && res.actions.every((a) => a.type === 'navigate_month')

      if (isOnlyNavigation) {
        const exec = onExecuteActions(res.actions)
        const assistantMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          text: res.reply,
          actions: res.actions,
          actionStatus: 'executed',
          executionNote: exec.summary,
        }
        setMessages((prev) => [...prev, assistantMsg])
      } else {
        const assistantMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          text: res.reply,
          actions: res.actions.length > 0 ? res.actions : undefined,
          actionStatus: res.actions.length > 0 ? 'pending' : undefined,
        }
        setMessages((prev) => [...prev, assistantMsg])
      }

      speakText(res.reply)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao conversar com a IA.'
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          text: msg,
          error: true,
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  function handleConfirmMessageActions(messageId: string) {
    const target = messages.find((m) => m.id === messageId)
    if (!target?.actions || target.actionStatus !== 'pending') return

    const { summary, snapshot } = onExecuteActions(target.actions)
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? {
              ...m,
              actionStatus: 'executed',
              executionNote: summary,
              undoSnapshot: snapshot,
            }
          : m,
      ),
    )
    speakText(summary)
  }

  function handleCancelMessageActions(messageId: string) {
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, actionStatus: 'cancelled' } : m)),
    )
  }

  function handleUndoMessageActions(messageId: string) {
    const target = messages.find((m) => m.id === messageId)
    if (!target?.undoSnapshot) return
    onRestoreSnapshot(target.undoSnapshot)
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? {
              ...m,
              actionStatus: 'undone',
              executionNote: 'Alteração desfeita com sucesso.',
              undoSnapshot: undefined,
            }
          : m,
      ),
    )
  }

  function renderActionPreview(action: AssistantAction, idx: number) {
    if (action.type === 'delete_transactions') {
      const matched = action.ids
        .map((id) => txMap.get(id))
        .filter((t): t is Transaction => Boolean(t))
      return (
        <div
          key={idx}
          className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-2.5 text-xs text-rose-200"
        >
          <div className="flex items-center gap-1.5 font-semibold text-rose-600 dark:text-rose-300">
            <Trash2 className="h-3.5 w-3.5 shrink-0" />
            <span>
              Excluir {action.ids.length} lançamento{action.ids.length > 1 ? 's' : ''}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">{action.summary}</p>
          {matched.length > 0 && (
            <ul className="mt-1.5 max-h-28 space-y-0.5 overflow-y-auto border-t border-rose-500/20 pt-1.5 text-[11px] text-slate-700 dark:text-slate-300">
              {matched.slice(0, 8).map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    • {t.description} ({formatMonthLabel(getTransactionMonthKey(t))})
                  </span>
                  <span className="shrink-0 font-medium">{formatCurrency(t.amount)}</span>
                </li>
              ))}
              {matched.length > 8 && (
                <li className="text-[10px] italic opacity-75">
                  + {matched.length - 8} outros lançamentos...
                </li>
              )}
            </ul>
          )}
        </div>
      )
    }

    if (action.type === 'update_transactions') {
      const matched = action.ids
        .map((id) => txMap.get(id))
        .filter((t): t is Transaction => Boolean(t))
      const changes: string[] = []
      if (action.patch.description) changes.push(`Nome → "${action.patch.description}"`)
      if (action.patch.amount !== undefined)
        changes.push(`Valor → ${formatCurrency(action.patch.amount)}`)
      if (action.patch.status)
        changes.push(`Status → ${action.patch.status === 'paid' ? 'Pago' : 'Pendente'}`)
      if (action.patch.date) changes.push(`Vencimento → ${action.patch.date}`)
      if (action.patch.budgetMonth)
        changes.push(`Mês no painel → ${formatMonthLabel(action.patch.budgetMonth)}`)
      if (action.patch.isFixed !== undefined)
        changes.push(`Fixo → ${action.patch.isFixed ? 'Sim' : 'Não'}`)

      return (
        <div
          key={idx}
          className="rounded-xl border border-blue-500/25 bg-blue-500/10 p-2.5 text-xs"
        >
          <div className="flex items-center gap-1.5 font-semibold text-blue-600 dark:text-blue-300">
            <Pencil className="h-3.5 w-3.5 shrink-0" />
            <span>
              Editar {action.ids.length} lançamento{action.ids.length > 1 ? 's' : ''}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">{action.summary}</p>
          {changes.length > 0 && (
            <p className="mt-1 text-[11px] font-medium text-blue-700 dark:text-blue-200">
              {changes.join(' · ')}
            </p>
          )}
          {matched.length > 0 && (
            <p className="mt-1 truncate text-[10px] text-slate-500 dark:text-slate-400">
              Afetados: {matched.slice(0, 4).map((t) => `${t.description} (${getTransactionMonthKey(t)})`).join(', ')}
              {matched.length > 4 ? ` +${matched.length - 4}` : ''}
            </p>
          )}
        </div>
      )
    }

    if (action.type === 'add_transactions') {
      return (
        <div
          key={idx}
          className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-2.5 text-xs"
        >
          <div className="flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-300">
            <PlusCircle className="h-3.5 w-3.5 shrink-0" />
            <span>
              Adicionar {action.items.length} lançamento{action.items.length > 1 ? 's' : ''}
              {action.repeatMonths ? ` (repetir ${action.repeatMonths} meses)` : ''}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">{action.summary}</p>
          <ul className="mt-1 space-y-0.5 text-[11px] text-slate-700 dark:text-slate-300">
            {action.items.slice(0, 5).map((it, i) => (
              <li key={i} className="flex items-center justify-between gap-2">
                <span className="truncate">
                  • {it.description} ({it.date})
                </span>
                <span className="shrink-0 font-medium">{formatCurrency(it.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      )
    }

    if (action.type === 'delete_card_items') {
      const matched = action.ids
        .map((id) => cardMap.get(id))
        .filter((c): c is CreditCardItem => Boolean(c))
      return (
        <div
          key={idx}
          className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-2.5 text-xs"
        >
          <div className="flex items-center gap-1.5 font-semibold text-rose-600 dark:text-rose-300">
            <Trash2 className="h-3.5 w-3.5 shrink-0" />
            <span>Excluir {action.ids.length} item(ns) da Fatura do Cartão</span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">{action.summary}</p>
          {matched.length > 0 && (
            <p className="mt-1 truncate text-[10px] text-slate-500 dark:text-slate-400">
              {matched.slice(0, 4).map((c) => c.description).join(', ')}
            </p>
          )}
        </div>
      )
    }

    return (
      <div
        key={idx}
        className="rounded-xl border border-indigo-500/25 bg-indigo-500/10 p-2.5 text-xs"
      >
        <div className="flex items-center gap-1.5 font-semibold text-indigo-600 dark:text-indigo-300">
          <Compass className="h-3.5 w-3.5 shrink-0" />
          <span>Navegar para {formatMonthLabel(action.monthKey)}</span>
        </div>
      </div>
    )
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={onClose} />

      <aside className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#090f1d]">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-lg shadow-indigo-500/25">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Assistente IA
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Chat e Voz · Manipule lançamentos em lote
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSpeakReplies((v) => {
                  const next = !v
                  if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                    window.speechSynthesis.cancel()
                  }
                  return next
                })
              }}
              title={speakReplies ? 'Desativar leitura por voz' : 'Ativar leitura por voz'}
              className={`rounded-xl p-2 transition ${
                speakReplies
                  ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {speakReplies ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                title="Limpar conversa"
                className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Aviso se a IA não estiver disponível */}
        {!hasGeminiKey && (
          <div className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Entre com sua conta para usar o Assistente IA.</span>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenSettings()
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-600"
            >
              <Settings className="h-3.5 w-3.5" />
              Configurar
            </button>
          </div>
        )}

        {/* Área de mensagens */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col justify-center space-y-5 px-2">
              <div className="text-center">
                <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-3xl bg-indigo-500/10 text-indigo-500 ring-1 ring-indigo-500/20">
                  <Mic className="h-6 w-6" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Fale ou digite o que deseja fazer
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Você pode excluir lançamentos errados do ano todo, alterar valores em lote,
                  adicionar contas ou tirar dúvidas. Tudo pede sua confirmação antes de alterar.
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                  Exemplos de comandos
                </p>
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={!hasGeminiKey}
                    onClick={() => void handleSend(s)}
                    className="block w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs text-slate-700 transition hover:border-indigo-400 hover:bg-indigo-50/50 disabled:opacity-50 dark:border-slate-800 dark:bg-[#0f172a] dark:text-slate-300 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-500/10"
                  >
                    “{s}”
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'rounded-br-sm bg-blue-600 text-white shadow-md shadow-blue-600/20'
                      : m.error
                        ? 'rounded-bl-sm border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                        : 'rounded-bl-sm border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-[#0f172a] dark:text-slate-200'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{m.text}</p>

                  {m.actions && m.actions.length > 0 && (
                    <div className="mt-3 space-y-2 border-t border-slate-200/70 pt-3 dark:border-slate-700/70">
                      {m.actions.map((act, idx) => renderActionPreview(act, idx))}

                      {m.actionStatus === 'pending' && (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleConfirmMessageActions(m.id)}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Confirmar e executar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancelMessageActions(m.id)}
                            className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-200/60 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            Cancelar
                          </button>
                        </div>
                      )}

                      {m.actionStatus === 'executed' && (
                        <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                          <span className="flex items-center gap-1.5">
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            {m.executionNote ?? 'Executado com sucesso!'}
                          </span>
                          {m.undoSnapshot && (
                            <button
                              type="button"
                              onClick={() => handleUndoMessageActions(m.id)}
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900/20 px-2 py-1 text-[11px] font-semibold hover:bg-slate-900/35 dark:bg-white/10 dark:hover:bg-white/20"
                            >
                              <Undo2 className="h-3 w-3" />
                              Desfazer
                            </button>
                          )}
                        </div>
                      )}

                      {m.actionStatus === 'cancelled' && (
                        <p className="text-[11px] italic text-slate-500 dark:text-slate-400">
                          Ação cancelada. Nada foi alterado.
                        </p>
                      )}

                      {m.actionStatus === 'undone' && (
                        <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                          ↺ {m.executionNote}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
              <span>Analisando seus lançamentos...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Rodapé: voz + input */}
        <div className="border-t border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-[#0b1222]">
          {voiceError && (
            <p className="mb-2 text-xs text-rose-500 dark:text-rose-400">{voiceError}</p>
          )}

          {isListening && (
            <div className="mb-2.5 flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-300">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 animate-ping rounded-full bg-rose-500" />
                Ouvindo sua voz... fale agora
              </span>
              <button
                type="button"
                onClick={stopListening}
                className="text-[11px] underline hover:opacity-80"
              >
                Parar
              </button>
            </div>
          )}

          <div className="flex items-end gap-2">
            <button
              type="button"
              disabled={!hasGeminiKey || loading || !speechSupported}
              onClick={toggleVoice}
              title={
                speechSupported
                  ? isListening
                    ? 'Parar gravação de voz'
                    : 'Falar comando por voz'
                  : 'Navegador sem suporte a voz'
              }
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition ${
                isListening
                  ? 'animate-pulse bg-rose-600 text-white shadow-lg shadow-rose-600/30'
                  : 'border border-slate-200 bg-white text-slate-600 hover:border-indigo-400 hover:text-indigo-600 disabled:opacity-40 dark:border-slate-700 dark:bg-[#0f172a] dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:text-indigo-400'
              }`}
            >
              {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>

            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              disabled={!hasGeminiKey || loading}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  void handleSend()
                }
              }}
              placeholder={
                isListening
                  ? 'Transcrevendo sua fala...'
                  : 'Digite ou clique no microfone...'
              }
              className="max-h-28 min-h-11 flex-1 resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-[#0f172a] dark:text-white dark:placeholder-slate-500"
            />

            <button
              type="button"
              disabled={!hasGeminiKey || loading || !input.trim()}
              onClick={() => void handleSend()}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-md shadow-blue-600/20 transition hover:bg-blue-500 disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>
    </div>
  )
}
