// Administração de usuários (MESMO ARQUIVO no SWR Compras web e no SWR Finanças;
// o que muda entre os dois vem pelas props).
import {
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  MessageCircle,
  RefreshCw,
  Send,
  Shield,
  ShieldOff,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Wand2,
  X,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import {
  adminCreateUser,
  adminDeleteUser,
  adminListAllUsers,
  adminSetUserPassword,
  adminUpdateUserAccess,
  type AuthSession,
  type UserProfile,
} from '../services/supabaseService'
import { ShareMessageModal } from './ShareMessageModal'

type Accent = 'emerald' | 'teal'

const ACCENT: Record<Accent, { btn: string; text: string; soft: string; focus: string }> = {
  emerald: {
    btn: 'bg-emerald-600 hover:bg-emerald-700',
    text: 'text-emerald-500',
    soft: 'bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25',
    focus: 'focus:border-emerald-500',
  },
  teal: {
    btn: 'bg-teal-600 hover:bg-teal-700',
    text: 'text-teal-500',
    soft: 'bg-teal-500/15 text-teal-500 hover:bg-teal-500/25',
    focus: 'focus:border-teal-500',
  },
}

interface AdminUsersModalProps {
  isOpen: boolean
  session: AuthSession
  onClose: () => void
  appName: string
  appUrl: string
  accent: Accent
  subtitle?: string
  /** Mensagem ao liberar alguém (undefined = padrão do diálogo de envio). */
  approvedMessage?: (name: string) => string | undefined
  /** Mensagem do botão "Convidar" (undefined = padrão do diálogo de envio). */
  inviteMessage?: () => string | undefined
  /** Linha extra na mensagem de dados de acesso (ex.: link do APK). */
  accessExtraLine?: string
  /** Chamado depois de qualquer mudança (para atualizar o contador de pendentes). */
  onChanged?: () => void
}

interface ShareState {
  open: boolean
  title?: string
  headline?: string
  name?: string
  email?: string
  subject?: string
  message?: string
}

const PASSWORD_CHARS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'

function generatePassword(length = 10): string {
  const bytes = new Uint32Array(length)
  crypto.getRandomValues(bytes)
  let out = ''
  for (const b of bytes) out += PASSWORD_CHARS[b % PASSWORD_CHARS.length]
  return out
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || ''
}

function formatDate(iso?: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

const EMPTY_FORM = { fullName: '', email: '', password: '', role: 'user' as 'user' | 'admin', isActive: true }

export function AdminUsersModal({
  isOpen,
  session,
  onClose,
  appName,
  appUrl,
  accent,
  subtitle,
  approvedMessage,
  inviteMessage,
  accessExtraLine,
  onChanged,
}: AdminUsersModalProps) {
  const a = ACCENT[accent]
  const [users, setUsers] = useState<UserProfile[]>([])
  const [loading, setLoading] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [share, setShare] = useState<ShareState>({ open: false })

  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [showPassword, setShowPassword] = useState(true)
  const [creating, setCreating] = useState(false)
  const [created, setCreated] = useState<{
    profile: UserProfile
    password: string
    needsEmailConfirmation: boolean
  } | null>(null)

  const [passwordTarget, setPasswordTarget] = useState<UserProfile | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(true)
  const [savingPassword, setSavingPassword] = useState(false)
  const [passwordDone, setPasswordDone] = useState<{ user: UserProfile; password: string } | null>(null)

  async function loadUsers() {
    setLoading(true)
    setError('')
    try {
      setUsers(await adminListAllUsers(session))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao listar usuários.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!isOpen) {
      // Ao fechar, some qualquer senha que estava na tela.
      setCreated(null)
      setForm(EMPTY_FORM)
      setFormOpen(false)
      setPasswordTarget(null)
      setNewPassword('')
      setConfirmPassword('')
      setPasswordDone(null)
      return
    }
    void loadUsers()
  }, [isOpen]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!isOpen) return null

  const pending = users.filter((u) => !u.isActive && u.id !== session.userId)
  const active = users
    .filter((u) => u.isActive || u.id === session.userId)
    .sort((x, y) => (x.fullName || x.email).localeCompare(y.fullName || y.email, 'pt-BR'))

  function patchUser(id: string, patch: Partial<UserProfile>) {
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)))
  }

  async function run(user: UserProfile, action: () => Promise<void>) {
    setBusyId(user.id)
    setError('')
    try {
      await action()
      onChanged?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível concluir.')
    } finally {
      setBusyId(null)
    }
  }

  function handleApprove(user: UserProfile) {
    void run(user, async () => {
      await adminUpdateUserAccess(session, user.id, { isActive: true })
      patchUser(user.id, { isActive: true })
      setShare({
        open: true,
        title: 'Avisar que o acesso foi liberado',
        headline: `${user.fullName || user.email} foi aprovado(a).`,
        name: user.fullName,
        message: approvedMessage?.(user.fullName),
      })
    })
  }

  function handleReject(user: UserProfile) {
    if (
      !window.confirm(
        `Recusar a solicitação de "${user.fullName || user.email}" (${user.email})?\n\nO cadastro será excluído e não pode ser desfeito. A pessoa pode se cadastrar de novo depois.`,
      )
    )
      return
    void run(user, async () => {
      await adminDeleteUser(session, user.id)
      setUsers((prev) => prev.filter((u) => u.id !== user.id))
    })
  }

  function handleBlock(user: UserProfile) {
    if (!window.confirm(`Bloquear o acesso de "${user.fullName || user.email}"?`)) return
    void run(user, async () => {
      await adminUpdateUserAccess(session, user.id, { isActive: false })
      patchUser(user.id, { isActive: false })
    })
  }

  function handleToggleRole(user: UserProfile) {
    const nextRole = user.role === 'admin' ? 'user' : 'admin'
    const label = nextRole === 'admin' ? 'tornar ADMINISTRADOR' : 'tirar o acesso de administrador de'
    if (!window.confirm(`Deseja ${label} "${user.fullName || user.email}"?`)) return
    void run(user, async () => {
      await adminUpdateUserAccess(session, user.id, { role: nextRole })
      patchUser(user.id, { role: nextRole })
    })
  }

  function handleDelete(user: UserProfile) {
    if (
      !window.confirm(
        `Excluir permanentemente "${user.fullName || user.email}" (${user.email})? Esta ação não pode ser desfeita.`,
      )
    )
      return
    void run(user, async () => {
      await adminDeleteUser(session, user.id)
      setUsers((prev) => prev.filter((u) => u.id !== user.id))
    })
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    setError('')
    const fullName = form.fullName.trim()
    const email = form.email.trim()
    if (!fullName) return setError('Informe o nome.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError('Informe um e-mail válido.')
    if (form.password.length < 6) return setError('A senha provisória precisa ter pelo menos 6 caracteres.')
    setCreating(true)
    try {
      const res = await adminCreateUser(session, { ...form, fullName, email })
      setCreated({ profile: res.profile, password: form.password, needsEmailConfirmation: res.needsEmailConfirmation })
      setForm(EMPTY_FORM)
      setFormOpen(false)
      await loadUsers()
      onChanged?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar o usuário.')
    } finally {
      setCreating(false)
    }
  }

  function openPasswordForm(user: UserProfile) {
    setFormOpen(false)
    setCreated(null)
    setPasswordDone(null)
    setError('')
    setPasswordTarget(user)
    setNewPassword('')
    setConfirmPassword('')
    setShowNewPassword(true)
  }

  async function handleSavePassword(e: FormEvent) {
    e.preventDefault()
    if (!passwordTarget) return
    setError('')
    if (newPassword.length < 6) return setError('A nova senha precisa ter pelo menos 6 caracteres.')
    if (newPassword !== confirmPassword) return setError('As senhas digitadas não coincidem.')
    setSavingPassword(true)
    try {
      await adminSetUserPassword(session, passwordTarget.id, newPassword)
      setPasswordDone({ user: passwordTarget, password: newPassword })
      setPasswordTarget(null)
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao alterar senha.')
    } finally {
      setSavingPassword(false)
    }
  }

  function passwordShareMessage() {
    if (!passwordDone) return ''
    const first = firstName(passwordDone.user.fullName)
    return [
      `Olá${first ? `, ${first}` : ''}!`,
      `Sua senha de acesso ao ${appName} foi atualizada.`,
      '',
      `Acesse: ${appUrl}`,
      `E-mail: ${passwordDone.user.email}`,
      `Nova senha: ${passwordDone.password}`,
    ].join('\n')
  }

  function accessMessage(): string {
    if (!created) return ''
    const lines = [
      `Oi${created.profile.fullName ? `, ${firstName(created.profile.fullName)}` : ''}! Criei seu acesso ao ${appName}.`,
      '',
      `Entre em: ${appUrl}`,
      `E-mail: ${created.profile.email}`,
      `Senha provisória: ${created.password}`,
    ]
    if (created.needsEmailConfirmation) {
      lines.push('', 'Antes do primeiro acesso, confirme seu e-mail pelo link que chegou na sua caixa de entrada.')
    }
    if (accessExtraLine) lines.push('', accessExtraLine)
    return lines.join('\n')
  }

  const inputCls = `w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none ${a.focus} dark:border-slate-700 dark:bg-slate-950`

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl dark:border dark:border-slate-800 dark:bg-[#0d1424] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className={`h-5 w-5 ${a.text}`} />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Usuários e Acessos</h2>
              {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void loadUsers()}
              title="Atualizar"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setFormOpen((v) => !v)
              setCreated(null)
              if (!formOpen && !form.password) setForm((f) => ({ ...f, password: generatePassword() }))
            }}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-white ${a.btn}`}
          >
            <UserPlus className="h-4 w-4" />
            Novo usuário
          </button>
          <button
            type="button"
            onClick={() => setShare({ open: true, message: inviteMessage?.() })}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Send className="h-4 w-4" />
            Convidar
          </button>
        </div>

        {error && <p className="mb-3 rounded-xl bg-rose-500/10 px-3 py-2 text-xs text-rose-400">{error}</p>}

        {passwordTarget && (
          <form
            onSubmit={handleSavePassword}
            className="mb-4 space-y-3 rounded-xl border border-sky-500/35 bg-sky-500/5 p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                  <KeyRound className="h-4 w-4 text-sky-500" />
                  {passwordTarget.id === session.userId
                    ? 'Alterar minha senha'
                    : `Alterar senha de ${passwordTarget.fullName || passwordTarget.email}`}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{passwordTarget.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setPasswordTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Nova senha
                <div className="mt-1 flex gap-1.5">
                  <div className="relative flex-1">
                    <input
                      className={`${inputCls} pr-9`}
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      autoComplete="new-password"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      title={showNewPassword ? 'Ocultar' : 'Mostrar'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const pwd = generatePassword()
                      setNewPassword(pwd)
                      setConfirmPassword(pwd)
                      setShowNewPassword(true)
                    }}
                    title="Gerar senha aleatória"
                    className="rounded-xl border border-slate-200 px-2.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Wand2 className="h-4 w-4" />
                  </button>
                </div>
              </label>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Confirmar nova senha
                <input
                  className={`mt-1 ${inputCls}`}
                  type={showNewPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita a nova senha"
                  autoComplete="new-password"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPasswordTarget(null)}
                className="rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingPassword}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-60 ${a.btn}`}
              >
                {savingPassword && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Salvar nova senha
              </button>
            </div>
          </form>
        )}

        {passwordDone && (
          <div className="mb-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4">
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              {passwordDone.user.id === session.userId
                ? 'Sua senha foi alterada com sucesso!'
                : `Senha de ${passwordDone.user.fullName || passwordDone.user.email} alterada!`}
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              A nova senha já vale imediatamente no SWR Compras (Web, Desktop e Android) e no SWR Finanças.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {passwordDone.user.id !== session.userId && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setShare({
                        open: true,
                        title: 'Enviar nova senha',
                        headline: `Para ${passwordDone.user.fullName || passwordDone.user.email}`,
                        name: passwordDone.user.fullName,
                        email: passwordDone.user.email,
                        subject: `Nova senha de acesso — ${appName}`,
                        message: passwordShareMessage(),
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-2 text-xs font-bold text-white hover:brightness-95"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp
                  </button>
                  <a
                    href={`mailto:${encodeURIComponent(passwordDone.user.email)}?subject=${encodeURIComponent(
                      `Nova senha de acesso — ${appName}`,
                    )}&body=${encodeURIComponent(passwordShareMessage())}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2 text-xs font-bold text-white hover:bg-sky-700"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    E-mail
                  </a>
                </>
              )}
              <button
                type="button"
                onClick={() => setPasswordDone(null)}
                className="rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Fechar
              </button>
            </div>
          </div>
        )}

        {formOpen && (
          <form
            onSubmit={handleCreate}
            className="mb-4 space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Incluir novo usuário</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Nome
                <input
                  className={`mt-1 ${inputCls}`}
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="Ex.: Maria Silva"
                  autoComplete="off"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                E-mail
                <input
                  className={`mt-1 ${inputCls}`}
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="email@exemplo.com"
                  autoComplete="off"
                />
              </label>
            </div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Senha provisória
              <div className="mt-1 flex gap-2">
                <input
                  className={`${inputCls} font-mono`}
                  type={showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  title={showPassword ? 'Ocultar' : 'Mostrar'}
                  className="rounded-xl border border-slate-200 px-2.5 text-slate-500 dark:border-slate-700"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, password: generatePassword() })}
                  className={`inline-flex items-center gap-1 rounded-xl px-3 text-xs font-semibold ${a.soft}`}
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  Gerar
                </button>
              </div>
            </label>
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                Papel
                <select
                  className={`rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950`}
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value as 'user' | 'admin' })}
                >
                  <option value="user">Usuário</option>
                  <option value="admin">Administrador</option>
                </select>
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                />
                Já liberar o acesso
              </label>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              A senha não fica salva em lugar nenhum: envie para a pessoa logo depois de criar. Se a confirmação de
              e-mail estiver ligada no Supabase, ela precisa confirmar pelo e-mail antes do primeiro login.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={creating}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-60 ${a.btn}`}
              >
                {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Criar usuário
              </button>
            </div>
          </form>
        )}

        {created && (
          <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
            <p className="flex items-center gap-2 text-sm font-bold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              Conta criada: {created.profile.fullName}
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              {created.profile.email} • senha provisória{' '}
              <span className="font-mono font-semibold">{created.password}</span>
              {created.profile.isActive ? ' • acesso liberado' : ' • aguardando liberação'}
            </p>
            {created.needsEmailConfirmation && (
              <p className="mt-2 rounded-lg bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-600 dark:text-amber-300">
                O Supabase pediu confirmação de e-mail: a pessoa precisa clicar no link que recebeu antes do primeiro
                login.
              </p>
            )}
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() =>
                  setShare({
                    open: true,
                    title: 'Enviar dados de acesso',
                    headline: `Para ${created.profile.fullName || created.profile.email}`,
                    name: created.profile.fullName,
                    message: accessMessage(),
                  })
                }
                className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-white ${a.btn}`}
              >
                <Send className="h-3.5 w-3.5" />
                Enviar dados de acesso
              </button>
              <button
                type="button"
                onClick={() => setCreated(null)}
                className="rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Fechar
              </button>
            </div>
          </div>
        )}

        {loading && users.length === 0 ? (
          <div className="flex justify-center py-10 text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : (
          <>
            <section className="mb-5">
              <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-500">
                <Clock className="h-3.5 w-3.5" />
                Solicitações pendentes ({pending.length})
              </h3>
              {pending.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 px-3 py-3 text-center text-xs text-slate-400 dark:border-slate-800">
                  Ninguém aguardando liberação.
                </p>
              ) : (
                <ul className="space-y-2">
                  {pending.map((user) => (
                    <li
                      key={user.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {user.fullName || 'Sem nome'}
                        </p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
                        {user.createdAt && (
                          <p className="text-[11px] text-slate-400">Cadastro: {formatDate(user.createdAt)}</p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === user.id}
                          onClick={() => handleApprove(user)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white ${a.btn}`}
                        >
                          {busyId === user.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5" />
                          )}
                          Aprovar
                        </button>
                        <button
                          type="button"
                          disabled={busyId === user.id}
                          onClick={() => handleReject(user)}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-500 hover:bg-rose-500/20"
                        >
                          <X className="h-3.5 w-3.5" />
                          Recusar
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                Usuários com acesso ({active.length})
              </h3>
              <ul className="space-y-2">
                {active.map((user) => {
                  const isSelf = user.id === session.userId
                  const busy = busyId === user.id
                  return (
                    <li
                      key={user.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {user.fullName || user.email}
                          </p>
                          {user.role === 'admin' && (
                            <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${a.soft}`}>ADMIN</span>
                          )}
                        </div>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
                      </div>
                      {isSelf ? (
                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openPasswordForm(user)}
                            title="Alterar minha senha"
                            className="inline-flex items-center gap-1 rounded-lg bg-sky-500/10 px-2.5 py-1.5 text-xs font-semibold text-sky-500 hover:bg-sky-500/20"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            Senha
                          </button>
                          <span className={`inline-flex items-center gap-1 text-xs font-medium ${a.text}`}>
                            <CheckCircle2 className="h-4 w-4" />
                            Você
                          </span>
                        </div>
                      ) : (
                        <div className="flex shrink-0 items-center gap-1">
                          {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin text-slate-400" />}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openPasswordForm(user)}
                            title="Alterar senha"
                            className="rounded-lg bg-sky-500/10 p-1.5 text-sky-500 hover:bg-sky-500/20"
                          >
                            <KeyRound className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              setShare({ open: true, name: user.fullName, message: inviteMessage?.() })
                            }
                            title="Enviar mensagem / app"
                            className={`rounded-lg p-1.5 ${a.soft}`}
                          >
                            <Send className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleRole(user)}
                            title={user.role === 'admin' ? 'Tornar usuário comum' : 'Tornar administrador'}
                            className="rounded-lg bg-indigo-500/10 p-1.5 text-indigo-500 hover:bg-indigo-500/20"
                          >
                            {user.role === 'admin' ? <ShieldOff className="h-4 w-4" /> : <Shield className="h-4 w-4" />}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleBlock(user)}
                            title="Bloquear acesso"
                            className="rounded-lg bg-amber-500/15 p-1.5 text-amber-500 hover:bg-amber-500/25"
                          >
                            <UserX className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDelete(user)}
                            title="Excluir usuário"
                            className="rounded-lg bg-rose-500/10 p-1.5 text-rose-500 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
              <p className="mt-3 text-[11px] text-slate-400">
                Bloqueados voltam para "Solicitações pendentes", onde dá para aprovar de novo.
              </p>
            </section>
          </>
        )}
      </div>

      <div onClick={(e) => e.stopPropagation()}>
        <ShareMessageModal
          isOpen={share.open}
          title={share.title}
          headline={share.headline}
          recipientName={share.name}
          recipientEmail={share.email}
          emailSubject={share.subject}
          initialMessage={share.message}
          onClose={() => setShare({ open: false })}
        />
      </div>
    </div>
  )
}
