import { AlertTriangle, Bell, BellRing, CalendarX2, CheckCircle2, Clock } from 'lucide-react'
import type { Transaction } from '../types/finance'
import { formatCurrency, getDueInfo, getRemainingAmount } from '../utils/format'

interface DueAlertsBannerProps {
  alertTransactions: Transaction[]
  webAlertsEnabled: boolean
  notificationPermission: NotificationPermission | 'unsupported'
  onToggleWebAlerts: () => void
  onTestWebAlert: () => void
  onPayClick: (tx: Transaction) => void
}

export function DueAlertsBanner({
  alertTransactions,
  webAlertsEnabled,
  notificationPermission,
  onToggleWebAlerts,
  onTestWebAlert,
  onPayClick,
}: DueAlertsBannerProps) {
  if (alertTransactions.length === 0) return null

  const overdueCount = alertTransactions.filter((t) => getDueInfo(t).state === 'overdue').length
  const dueSoonCount = alertTransactions.length - overdueCount

  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 shadow-xs dark:border-amber-500/25 dark:bg-amber-950/25">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Alertas de vencimento ({alertTransactions.length})
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {overdueCount > 0 && (
                <span className="font-semibold text-rose-600 dark:text-rose-400">
                  {overdueCount} {overdueCount === 1 ? 'conta atrasada' : 'contas atrasadas'}
                </span>
              )}
              {overdueCount > 0 && dueSoonCount > 0 && ' · '}
              {dueSoonCount > 0 && (
                <span className="font-medium text-amber-700 dark:text-amber-300">
                  {dueSoonCount}{' '}
                  {dueSoonCount === 1 ? 'vence hoje ou em breve' : 'vencem hoje ou em breve'}
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {notificationPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={onToggleWebAlerts}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                webAlertsEnabled && notificationPermission === 'granted'
                  ? 'bg-teal-600 text-white hover:bg-teal-700'
                  : 'border border-amber-300 bg-white text-slate-700 hover:bg-amber-100/60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {webAlertsEnabled && notificationPermission === 'granted' ? (
                <>
                  <BellRing className="h-3.5 w-3.5" />
                  Alertas Web ativos
                </>
              ) : (
                <>
                  <Bell className="h-3.5 w-3.5" />
                  Ativar alertas Web
                </>
              )}
            </button>
          )}
          {webAlertsEnabled && notificationPermission === 'granted' && (
            <button
              type="button"
              onClick={onTestWebAlert}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Testar notificação
            </button>
          )}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {alertTransactions.map((tx) => {
          const due = getDueInfo(tx)
          const remaining = getRemainingAmount(tx)
          const isOverdue = due.state === 'overdue'

          return (
            <div
              key={tx.id}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                isOverdue
                  ? 'border-rose-200 bg-white dark:border-rose-500/30 dark:bg-slate-900/90'
                  : 'border-amber-200 bg-white dark:border-amber-500/30 dark:bg-slate-900/90'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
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
                  <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                    {tx.description}
                  </p>
                  <p
                    className={`text-[11px] font-medium ${
                      isOverdue
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {due.label} · {formatCurrency(remaining)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onPayClick(tx)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-teal-700"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Efetivar
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}
