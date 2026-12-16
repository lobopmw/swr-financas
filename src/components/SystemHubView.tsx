import {
  Copy,
  Download,
  FileUp,
  FolderCog,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'

interface SystemHubViewProps {
  isAdmin: boolean
  pendingUsersCount: number
  hasGeminiKey: boolean
  hasMonthTransactions: boolean
  hasPreviousFixed: boolean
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

export function SystemHubView({
  isAdmin,
  pendingUsersCount,
  hasGeminiKey,
  hasMonthTransactions,
  hasPreviousFixed,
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
}: SystemHubViewProps) {
  return (
    <div className="space-y-5">
      {/* Bloco 1: Sistema */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#0d1424] sm:p-6">
        <div className="mb-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
            Sistema
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Gerencie categorias, inteligência artificial e acessos da família.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <button
            type="button"
            onClick={onOpenCategories}
            className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-left transition hover:border-blue-400 hover:bg-white dark:border-slate-800 dark:bg-[#090f1d] dark:hover:border-blue-500/50 dark:hover:bg-[#131f38]"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/15 text-blue-500">
              <FolderCog className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-white">Categorias</p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Criar, ativar ou desativar categorias de ganhos e gastos.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenAiSettings}
            className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-left transition hover:border-indigo-400 hover:bg-white dark:border-slate-800 dark:bg-[#090f1d] dark:hover:border-indigo-500/50 dark:hover:bg-[#131f38]"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Configurações (IA)
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {hasGeminiKey
                    ? 'Chave da IA configurada e pronta para uso.'
                    : 'Configure a chave do Gemini para análises e importação.'}
                </p>
              </div>
            </div>
            <span
              className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${
                hasGeminiKey ? 'bg-emerald-500' : 'bg-amber-400'
              }`}
            />
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdminUsers}
              className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-left transition hover:border-teal-400 hover:bg-white dark:border-slate-800 dark:bg-[#090f1d] dark:hover:border-teal-500/50 dark:hover:bg-[#131f38]"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-500/15 text-teal-400">
                  <Shield className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Usuários (Admin)
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Aprovar acessos, criar contas e gerenciar permissões.
                  </p>
                </div>
              </div>
              {pendingUsersCount > 0 && (
                <span className="shrink-0 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">
                  {pendingUsersCount}
                </span>
              )}
            </button>
          )}
        </div>
      </section>

      {/* Bloco 2: Importação & Automação */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#0d1424] sm:p-6">
        <div className="mb-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
            Importação & Automação
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Importe faturas/extratos com IA e projete contas fixas automaticamente.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <button
            type="button"
            onClick={onOpenImport}
            className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-left transition hover:border-indigo-400 hover:bg-white dark:border-slate-800 dark:bg-[#090f1d] dark:hover:border-indigo-500/50 dark:hover:bg-[#131f38]"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
              <FileUp className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                Importar Extrato / PDF
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Envie PDF de fatura, extrato bancário, OFX ou CSV.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onProjectFixed12}
            className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-left transition hover:border-teal-400 hover:bg-white dark:border-slate-800 dark:bg-[#090f1d] dark:hover:border-teal-500/50 dark:hover:bg-[#131f38]"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-500/15 text-teal-400">
              <Copy className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-teal-700 dark:text-teal-300">
                Projetar fixos (12 meses)
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Replica automaticamente os lançamentos fixos pelos próximos 12 meses.
              </p>
            </div>
          </button>

          {hasPreviousFixed && (
            <button
              type="button"
              onClick={onCopyPreviousFixed}
              className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-left transition hover:border-teal-400 hover:bg-white dark:border-slate-800 dark:bg-[#090f1d] dark:hover:border-teal-500/50 dark:hover:bg-[#131f38]"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-500/15 text-teal-400">
                <Settings className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-teal-700 dark:text-teal-300">
                  Copiar fixos do mês anterior
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Traz apenas as contas fixas do mês anterior para o mês atual.
                </p>
              </div>
            </button>
          )}
        </div>
      </section>

      {/* Bloco 3: Exportar & Backup */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#0d1424] sm:p-6">
        <div className="mb-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
            Exportar & Backup
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Exporte planilhas, salve cópias de segurança ou limpe meses antigos.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            disabled={!hasMonthTransactions}
            onClick={onExportCsv}
            className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-left transition hover:border-indigo-400 hover:bg-white disabled:opacity-40 dark:border-slate-800 dark:bg-[#090f1d] dark:hover:border-indigo-500/50 dark:hover:bg-[#131f38]"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-500/15 text-slate-500 dark:text-slate-300">
              <Download className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                Exportar CSV do mês
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Baixe os lançamentos do mês em planilha.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onExportJson}
            className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-left transition hover:border-indigo-400 hover:bg-white dark:border-slate-800 dark:bg-[#090f1d] dark:hover:border-indigo-500/50 dark:hover:bg-[#131f38]"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-500/15 text-slate-500 dark:text-slate-300">
              <Download className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                Baixar backup JSON
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Cópia completa de categorias, lançamentos e faturas.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onRestoreBackup}
            className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-left transition hover:border-indigo-400 hover:bg-white dark:border-slate-800 dark:bg-[#090f1d] dark:hover:border-indigo-500/50 dark:hover:bg-[#131f38]"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-500/15 text-slate-500 dark:text-slate-300">
              <Upload className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-white">Restaurar backup</p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Carregue um arquivo JSON salvo anteriormente.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onPurgeOldMonths}
            className="flex items-start gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-left transition hover:bg-rose-500/20"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-500/20 text-rose-500 dark:text-rose-400">
              <Trash2 className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-rose-600 dark:text-rose-400">
                Limpar meses &lt; Dez/2026
              </p>
              <p className="mt-0.5 text-xs text-rose-600/80 dark:text-rose-300/80">
                Remove lançamentos antigos anteriores a Dezembro/2026.
              </p>
            </div>
          </button>
        </div>
      </section>
    </div>
  )
}
