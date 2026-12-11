import { Clock, Loader2, Lock, LogIn, LogOut, Mail, RefreshCw, User, UserPlus } from 'lucide-react'
import { useState } from 'react'
import {
  fetchMyProfile,
  signInWithEmail,
  signOutAccount,
  signUpWithEmail,
  type AuthSession,
} from '../services/supabaseService'
import { SwrLogo } from './SwrLogo'

interface AuthGateScreenProps {
  session: AuthSession | null
  onAuthenticated: (session: AuthSession) => void
  onSignedOut: () => void
}

export function AuthGateScreen({
  session,
  onAuthenticated,
  onSignedOut,
}: AuthGateScreenProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState(session?.email ?? '')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  const isWaitingApproval = Boolean(session && session.profile && !session.profile.isActive)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setInfo('')

    if (!email.trim() || !password) {
      setError('Preencha e-mail e senha.')
      return
    }
    if (mode === 'signup' && !fullName.trim()) {
      setError('Informe seu nome completo.')
      return
    }

    setLoading(true)
    try {
      if (mode === 'login') {
        const res = await signInWithEmail(email, password)
        onAuthenticated(res.session)
      } else {
        const res = await signUpWithEmail(fullName, email, password)
        if (res.needsEmailConfirmation) {
          setInfo(
            'Conta criada! Verifique seu e-mail para confirmar o cadastro e aguarde a aprovação do administrador.',
          )
          setMode('login')
        } else if (res.session) {
          onAuthenticated(res.session)
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao autenticar.')
    } finally {
      setLoading(false)
    }
  }

  async function handleRecheckApproval() {
    if (!session) return
    setLoading(true)
    setError('')
    try {
      const profile = await fetchMyProfile(session)
      onAuthenticated({ ...session, profile })
      if (profile && !profile.isActive) {
        setInfo('Seu acesso ainda está aguardando aprovação do administrador.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao verificar status.')
    } finally {
      setLoading(false)
    }
  }

  async function handleLogout() {
    await signOutAccount()
    onSignedOut()
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-slate-100">
      <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/95 p-7 shadow-2xl">
        <div className="mb-6 flex justify-center">
          <SwrLogo />
        </div>

        {isWaitingApproval ? (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
              <Clock className="h-7 w-7" />
            </div>
            <h1 className="text-lg font-bold text-white">Aguardando aprovação</h1>
            <p className="text-sm text-slate-400">
              Sua conta (<strong className="text-slate-200">{session?.email}</strong>) foi criada,
              mas precisa ser liberada pelo administrador para acessar o SWR Finanças.
            </p>

            {info && (
              <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-300">{info}</p>
            )}
            {error && (
              <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{error}</p>
            )}

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                disabled={loading}
                onClick={handleRecheckApproval}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Verificar novamente
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800"
              >
                <LogOut className="h-4 w-4" />
                Sair desta conta
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="mb-5 text-center">
              <h1 className="text-lg font-bold text-white">
                {mode === 'login' ? 'Acesse sua conta' : 'Criar nova conta'}
              </h1>
              <p className="mt-1 text-xs text-slate-400">
                {mode === 'login'
                  ? 'Use as mesmas credenciais do SWR Compras (Supabase)'
                  : 'Novas contas passam por aprovação manual do administrador'}
              </p>
            </div>

            <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-950 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login')
                  setError('')
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  mode === 'login'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup')
                  setError('')
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  mode === 'signup'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Criar conta
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Nome completo
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Seu nome"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-10 pr-3.5 text-sm text-white outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">E-mail</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seu@email.com"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-10 pr-3.5 text-sm text-white outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Senha</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
                  <input
                    type="password"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-10 pr-3.5 text-sm text-white outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
              </div>

              {info && (
                <p className="rounded-xl bg-teal-500/10 px-3 py-2 text-xs text-teal-300">{info}</p>
              )}
              {error && (
                <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{error}</p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-500 disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : mode === 'login' ? (
                  <LogIn className="h-4 w-4" />
                ) : (
                  <UserPlus className="h-4 w-4" />
                )}
                {mode === 'login' ? 'Entrar no SWR Finanças' : 'Solicitar cadastro'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  )
}
