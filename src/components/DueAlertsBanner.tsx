import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  BellRing,
  CalendarX2,
  Check,
  CheckCircle2,
  Clock,
  Send,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react'
import { fromCents } from '../logic/hiddenExpenses'
import type { FinanceNote, Transaction } from '../types/finance'
import {
  formatCurrency,
  formatDayWithWeekday,
  formatMonthLabel,
  getDueInfo,
  getRemainingAmount,
} from '../utils/format'

interface DueAlertsDrawerProps {
  isOpen: boolean
  currentMonthKey: string
  alertTransactions: Transaction[]
  alertNotes?: FinanceNote[]
  webAlertsEnabled: boolean
  notificationPermission: NotificationPermission | 'unsupported'
  onClose: () => void
  onToggleWebAlerts: () => void
  onTestWebAlert: () => void
  onPayClick: (tx: Transaction) => void
  onDeleteClick: (id: string) => void
  onGoToMonth: (monthKey: string) => void
  onLaunchNote?: (note: FinanceNote) => void
  onToggleNoteDone?: (id: string) => void
  onOpenAgenda?: () => void
}

function noteDaysUntil(isoDate: string): number {
  const now = new Date()
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const [y, m, d] = isoDate.split('-').map(Number)
  return Math.round((Date.UTC(y, m - 1, d) - todayUtc) / 86_400_000)
}

export function DueAlertsDrawer({
  isOpen,
  currentMonthKey,
  alertTransactions,
  alertNotes = [],
  webAlertsEnabled,
  notificationPermission,
  onClose,
  onToggleWebAlerts,
  onTestWebAlert,
  onPayClick,
  onDeleteClick,
  onGoToMonth,
  onLaunchNote,
  onToggleNoteDone,
  onOpenAgenda,
}: DueAlertsDrawerProps) {
  if (!isOpen) return null

  const currentMonthAlerts = alertTransactions.filter((t) =>
    t.date.startsWith(currentMonthKey),
  )
  const otherMonthsAlerts = alertTransactions.filter(
    (t) => !t.date.startsWith(currentMonthKey),
  )

  // Agrupa alertas de outros meses por YYYY-MM
  const groupedOtherMonths = new Map<string, Transaction[]>()
  for (const tx of otherMonthsAlerts) {
    const mk = tx.date.slice(0, 7)
    const list = groupedOtherMonths.get(mk) ?? []
    list.push(tx)
    groupedOtherMonths.set(mk, list)
  }

  function renderAlertCard(tx: Transaction, showGoToMonth: boolean) {
    const due = getDueInfo(tx)
    const remaining = getRemainingAmount(tx)
    const isOverdue = due.state === 'overdue'
    const txMonthKey = tx.date.slice(0, 7)

    return (
      <div
        key={tx.id}
        className={`rounded-xl border p-3.5 transition ${
          isOverdue
            ? 'border-rose-200 bg-rose-50/50 dark:border-rose-500/25 dark:bg-rose-950/20'
            : 'border-amber-200 bg-amber-50/50 dark:border-amber-500/25 dark:bg-amber-950/20'
        }`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-start gap-2.5">
            <span
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                isOverdue
                  ? 'bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400'
              }`}
            >
              {isOverdue ? (
                <CalendarX2 className="h-4 w-4" />
              ) : (
                <Clock className="h-4 w-4" />
              )}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                {tx.description}
              </p>
              <p
                className={`mt-0.5 text-xs font-medium ${
                  isOverdue
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-amber-700 dark:text-amber-300'
                }`}
              >
                {due.label} · {formatDayWithWeekday(tx.date)}
              </p>
              <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                {formatCurrency(remaining)}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => onDeleteClick(tx.id)}
            title="Excluir lançamento"
            className="inline-flex items-center gap-1 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Excluir
          </button>
          {showGoToMonth && (
            <button
              type="button"
              onClick={() => {
                onGoToMonth(txMonthKey)
                onClose()
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Ver mês
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onClose()
              onPayClick(tx)
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Efetivar pagamento
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0a101f]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho do Drawer */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Central de Alertas
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {alertTransactions.length === 0
                  ? 'Tudo em dia por aqui'
                  : `${alertTransactions.length} ${
                      alertTransactions.length === 1
                        ? 'vencimento requer atenção'
                        : 'vencimentos requerem atenção'
                    }`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Fechar central de alertas"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Controle de Notificações Web */}
        {notificationPermission !== 'unsupported' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-[#0d1424]">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Notificações do navegador
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleWebAlerts}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  webAlertsEnabled && notificationPermission === 'granted'
                    ? 'bg-teal-600 text-white hover:bg-teal-700'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {webAlertsEnabled && notificationPermission === 'granted' ? (
                  <>
                    <BellRing className="h-3.5 w-3.5" />
                    Ativos
                  </>
                ) : (
                  <>
                    <Bell className="h-3.5 w-3.5" />
                    Ativar
                  </>
                )}
              </button>

              {webAlertsEnabled &&
                notificationPermission === 'granted' &&
                (alertTransactions.length > 0 || alertNotes.length > 0) && (
                  <button
                    type="button"
                    onClick={onTestWebAlert}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Testar
                  </button>
                )}
            </div>
          </div>
        )}

        {/* Lista de alertas agrupada por mês */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {alertTransactions.length === 0 && alertNotes.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
                <CheckCircle2 className="h-6 w-6" />
              </span>
              <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                Nenhum vencimento pendente em alerta
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Quando alguma conta ou Post-it agendado ficar próximo da data, ele aparecerá aqui.
              </p>
            </div>
          ) : (
            <>
              {alertNotes.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-300">
                      <StickyNote className="h-3.5 w-3.5" />
                      Post-its agendados (2 semanas antes)
                    </p>
                    {onOpenAgenda && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenAgenda()
                          onClose()
                        }}
                        className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        Abrir Agenda
                      </button>
                    )}
                  </div>
                  <div className="space-y-2.5">
                    {alertNotes.map((note) => {
                      const days = note.dueDate ? noteDaysUntil(note.dueDate) : 0
                      const isOverdue = days < 0
                      const dayLabel =
                        days < 0
                          ? `Atrasado há ${Math.abs(days)} ${Math.abs(days) === 1 ? 'dia' : 'dias'}`
                          : days === 0
                            ? 'É hoje!'
                            : days === 1
                              ? 'É amanhã!'
                              : `Faltam ${days} dias`
                      return (
                        <div
                          key={note.id}
                          className={`rounded-xl border p-3.5 ${
                            isOverdue
                              ? 'border-rose-200 bg-rose-50/50 dark:border-rose-500/25 dark:bg-rose-950/20'
                              : 'border-amber-200 bg-amber-50/50 dark:border-amber-500/25 dark:bg-amber-950/20'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-300">
                              <StickyNote className="h-4 w-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                                {note.title}
                              </p>
                              <p
                                className={`mt-0.5 text-xs font-medium ${
                                  isOverdue
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {dayLabel} · {note.dueDate?.split('-').reverse().join('/')}
                              </p>
                              {note.estimatedCents ? (
                                <p className="mt-1 text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                                  {formatCurrency(fromCents(note.estimatedCents))}
                                </p>
                              ) : null}
                            </div>
                          </div>
                          <div className="mt-3 flex items-center justify-end gap-2">
                            {onToggleNoteDone && (
                              <button
                                type="button"
                                onClick={() => onToggleNoteDone(note.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Concluir
                              </button>
                            )}
                            {onLaunchNote && (
                              <button
                                type="button"
                                onClick={() => onLaunchNote(note)}
                                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                              >
                                <Send className="h-3.5 w-3.5" />
                                Lançar no mês
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
              {currentMonthAlerts.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Mês selecionado ({formatMonthLabel(currentMonthKey)})
                  </p>
                  <div className="space-y-2.5">
                    {currentMonthAlerts.map((tx) => renderAlertCard(tx, false))}
                  </div>
                </div>
              )}

              {Array.from(groupedOtherMonths.entries()).map(([mk, items]) => (
                <div key={mk} className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                      Pendências de {formatMonthLabel(mk)}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onGoToMonth(mk)
                        onClose()
                      }}
                      className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      Ir para este mês
                    </button>
                  </div>
                  <div className="space-y-2.5">
                    {items.map((tx) => renderAlertCard(tx, true))}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </aside>
    </div>
  )
}
