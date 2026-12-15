import {
  Copy,
  Download,
  FileUp,
  FolderCog,
  Settings,
  Shield,
  Trash2,
  Upload,
  X,
} from 'lucide-react'

interface SystemHubModalProps {
  isOpen: boolean
  isAdmin: boolean
  pendingUsersCount: number
  hasGeminiKey: boolean
  hasMonthTransactions: boolean
  hasPreviousFixed: boolean
  onClose: () => void
  onOpenImport: () => void
  onOpenCategories: () => void
  onOpenAiSettings: () => void
  onOpenAdminUsers: () => void
  onProjectFixed12: () => void
  onCopyPreviousFixed: () => void
  onExportCsv: () => void
  onExportJson: () => void
  onRestoreBackup: () => void
  onPurgeOldMonths: () => void
}

export function SystemHubModal({
  isOpen,
  isAdmin,
  pendingUsersCount,
  hasGeminiKey,
  hasMonthTransactions,
  hasPreviousFixed,
  onClose,
  onOpenImport,
  onOpenCategories,
  onOpenAiSettings,
  onOpenAdminUsers,
  onProjectFixed12,
  onCopyPreviousFixed,
  onExportCsv,
  onExportJson,
  onRestoreBackup,
  onPurgeOldMonths,
}: SystemHubModalProps) {
  if (!isOpen) return null

  const runAndClose = (fn: () => void) => () => {
    onClose()
    fn()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-6 shadow-2xl dark:border dark:border-slate-800 dark:bg-slate-900 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <Settings className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Configurações & Dados
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tudo organizado em um só lugar
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5">
          {/* Bloco 1: Sistema */}
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Sistema
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={runAndClose(onOpenCategories)}
                className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 transition hover:border-blue-400 hover:bg-white dark:hover:bg-[#131f38] dark:border-slate-800 dark:bg-[#090f1d] dark:text-slate-200 dark:hover:border-blue-500/50"
              >
                <FolderCog className="h-4 w-4 text-blue-500" />
                Categorias
              </button>

              <button
                type="button"
                onClick={runAndClose(onOpenAiSettings)}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 transition hover:border-indigo-400 hover:bg-white dark:hover:bg-[#131f38] dark:border-slate-800 dark:bg-[#090f1d] dark:text-slate-200 dark:hover:border-indigo-500/50"
              >
                <span className="flex items-center gap-2.5">
                  <Settings className="h-4 w-4 text-indigo-400" />
                  Configurações (IA)
                </span>
                <span
                  className={`h-2 w-2 rounded-full ${
                    hasGeminiKey ? 'bg-emerald-500' : 'bg-amber-400'
                  }`}
                />
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={runAndClose(onOpenAdminUsers)}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 transition hover:border-teal-400 hover:bg-white dark:hover:bg-[#131f38] dark:border-slate-800 dark:bg-[#090f1d] dark:text-slate-200 dark:hover:border-teal-500/50 sm:col-span-2"
                >
                  <span className="flex items-center gap-2.5">
                    <Shield className="h-4 w-4 text-teal-500" />
                    Usuários (Admin)
                  </span>
                  {pendingUsersCount > 0 && (
                    <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">
                      {pendingUsersCount} pendente(s)
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Bloco 2: Importação & Fixos */}
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Importação & Automação
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={runAndClose(onOpenImport)}
                className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 transition hover:border-indigo-400 hover:bg-white dark:hover:bg-[#131f38] dark:border-slate-800 dark:bg-[#090f1d] dark:text-slate-200 dark:hover:border-indigo-500/50"
              >
                <FileUp className="h-4 w-4 text-indigo-400" />
                Importar Extrato / PDF
              </button>

              <button
                type="button"
                onClick={runAndClose(onProjectFixed12)}
                className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-semibold text-teal-700 transition hover:border-teal-400 hover:bg-white dark:hover:bg-[#131f38] dark:border-slate-800 dark:bg-[#090f1d] dark:text-teal-300 dark:hover:border-teal-500/50"
              >
                <Copy className="h-4 w-4" />
                Projetar fixos (12 meses)
              </button>

              {hasPreviousFixed && (
                <button
                  type="button"
                  onClick={runAndClose(onCopyPreviousFixed)}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-semibold text-teal-700 transition hover:border-teal-400 hover:bg-white dark:hover:bg-[#131f38] dark:border-slate-800 dark:bg-[#090f1d] dark:text-teal-300 dark:hover:border-teal-500/50 sm:col-span-2"
                >
                  <Copy className="h-4 w-4" />
                  Copiar fixos do mês anterior
                </button>
              )}
            </div>
          </div>

          {/* Bloco 3: Backup & Limpeza */}
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Exportar & Backup
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={!hasMonthTransactions}
                onClick={runAndClose(onExportCsv)}
                className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 transition hover:bg-white dark:hover:bg-[#131f38] disabled:opacity-40 dark:border-slate-800 dark:bg-[#090f1d] dark:text-slate-300"
              >
                <Download className="h-4 w-4 text-slate-400" />
                Exportar CSV do mês
              </button>

              <button
                type="button"
                onClick={runAndClose(onExportJson)}
                className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 transition hover:bg-white dark:hover:bg-[#131f38] dark:border-slate-800 dark:bg-[#090f1d] dark:text-slate-300"
              >
                <Download className="h-4 w-4 text-slate-400" />
                Baixar backup JSON
              </button>

              <button
                type="button"
                onClick={runAndClose(onRestoreBackup)}
                className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 transition hover:bg-white dark:hover:bg-[#131f38] dark:border-slate-800 dark:bg-[#090f1d] dark:text-slate-300"
              >
                <Upload className="h-4 w-4 text-slate-400" />
                Restaurar backup
              </button>

              <button
                type="button"
                onClick={runAndClose(onPurgeOldMonths)}
                className="flex items-center gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-left text-xs font-semibold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-400"
              >
                <Trash2 className="h-4 w-4" />
                Limpar meses &lt; Dez/2026
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
