import { CheckCircle2, Loader2, Shield, Trash2, UserCheck, UserX, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  adminDeleteUser,
  adminListAllUsers,
  adminUpdateUserAccess,
  type AuthSession,
  type UserProfile,
} from '../services/supabaseService'

interface AdminUsersModalProps {
  isOpen: boolean
  session: AuthSession
  onClose: () => void
}

export function AdminUsersModal({ isOpen, session, onClose }: AdminUsersModalProps) {
  const [users, setUsers] = useState<UserProfile[]>([])
  const [loading, setLoading] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isOpen) return
    setLoading(true)
    setError('')
    adminListAllUsers(session)
      .then(setUsers)
      .catch((err) => setError(err instanceof Error ? err.message : 'Erro ao listar usuários.'))
      .finally(() => setLoading(false))
  }, [isOpen, session])

  if (!isOpen) return null

  async function handleToggleActive(user: UserProfile) {
    setBusyId(user.id)
    setError('')
    try {
      await adminUpdateUserAccess(session, user.id, { isActive: !user.isActive })
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, isActive: !u.isActive } : u)),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar usuário.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleDeleteUser(user: UserProfile) {
    if (
      !window.confirm(
        `Excluir permanentemente o usuário "${user.fullName || user.email}" (${user.email})? Esta ação não pode ser desfeita.`,
      )
    ) {
      return
    }
    setBusyId(user.id)
    setError('')
    try {
      await adminDeleteUser(session, user.id)
      setUsers((prev) => prev.filter((u) => u.id !== user.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir usuário.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-6 shadow-2xl dark:border dark:border-slate-800 dark:bg-slate-900 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-teal-500" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Usuários e Acessos (Supabase)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Compartilhado com o SWR Compras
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

        {error && (
          <p className="mb-3 rounded-xl bg-rose-500/10 px-3 py-2 text-xs text-rose-500">{error}</p>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-10 text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : (
          <ul className="space-y-2">
            {users.map((user) => {
              const isSelf = user.id === session.userId
              return (
                <li
                  key={user.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {user.fullName || user.email}
                      </p>
                      {user.role === 'admin' && (
                        <span className="rounded bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-bold text-teal-600 dark:text-teal-400">
                          ADMIN
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {user.email}
                    </p>
                  </div>

                  {isSelf ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-500">
                      <CheckCircle2 className="h-4 w-4" />
                      Você
                    </span>
                  ) : (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === user.id}
                        onClick={() => handleToggleActive(user)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                          user.isActive
                            ? 'bg-amber-500/15 text-amber-600 hover:bg-amber-500/25 dark:text-amber-400'
                            : 'bg-emerald-600 text-white hover:bg-emerald-700'
                        }`}
                      >
                        {busyId === user.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : user.isActive ? (
                          <>
                            <UserX className="h-3.5 w-3.5" />
                            Bloquear
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-3.5 w-3.5" />
                            Aprovar
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={busyId === user.id}
                        onClick={() => handleDeleteUser(user)}
                        title="Excluir usuário permanentemente"
                        aria-label={`Excluir ${user.email}`}
                        className="rounded-lg bg-rose-500/10 p-1.5 text-rose-600 transition hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
