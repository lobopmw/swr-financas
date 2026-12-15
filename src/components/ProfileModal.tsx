import { Camera, CheckCircle2, KeyRound, Loader2, Trash2, User, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { updateMyPassword, type AuthSession } from '../services/supabaseService'

interface ProfileModalProps {
  isOpen: boolean
  session: AuthSession
  avatarDataUrl: string
  onClose: () => void
  onSaveProfile: (fullName: string, avatarDataUrl: string) => Promise<void>
}

function resizeImageToAvatarDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Arquivo de imagem inválido.'))
      img.onload = () => {
        const size = 160
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('Erro ao processar imagem.'))
          return
        }

        // Crop central quadrado
        const minSide = Math.min(img.width, img.height)
        const sx = (img.width - minSide) / 2
        const sy = (img.height - minSide) / 2
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)

        resolve(canvas.toDataURL('image/jpeg', 0.82))
      }
      img.src = String(reader.result ?? '')
    }
    reader.readAsDataURL(file)
  })
}

export function ProfileModal({
  isOpen,
  session,
  avatarDataUrl,
  onClose,
  onSaveProfile,
}: ProfileModalProps) {
  const [fullName, setFullName] = useState('')
  const [previewAvatar, setPreviewAvatar] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwdSaving, setPwdSaving] = useState(false)
  const [pwdMsg, setPwdMsg] = useState('')
  const [pwdError, setPwdError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!isOpen) return
    setFullName(session.profile?.fullName || '')
    setPreviewAvatar(avatarDataUrl)
    setError('')
    setNewPassword('')
    setConfirmPassword('')
    setPwdMsg('')
    setPwdError('')
  }, [isOpen, session, avatarDataUrl])

  if (!isOpen) return null

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setError('')
    try {
      const dataUrl = await resizeImageToAvatarDataUrl(file)
      setPreviewAvatar(dataUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar imagem.')
    }
    e.target.value = ''
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSaveProfile(fullName, previewAvatar)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar perfil.')
    } finally {
      setSaving(false)
    }
  }

  async function handleChangePassword() {
    setPwdError('')
    setPwdMsg('')
    if (newPassword.trim().length < 6) {
      setPwdError('A nova senha deve ter pelo menos 6 caracteres.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPwdError('As senhas não coincidem.')
      return
    }
    setPwdSaving(true)
    try {
      await updateMyPassword(session, newPassword)
      setNewPassword('')
      setConfirmPassword('')
      setPwdMsg('Senha alterada com sucesso!')
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : 'Não foi possível alterar a senha.')
    } finally {
      setPwdSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-t-2xl bg-white p-6 shadow-2xl dark:border dark:border-slate-800 dark:bg-slate-900 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Meu Perfil</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{session.email}</p>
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

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Avatar */}
          <div className="flex flex-col items-center gap-3">
            <div className="relative">
              {previewAvatar ? (
                <img
                  src={previewAvatar}
                  alt="Foto de perfil"
                  className="h-24 w-24 rounded-full object-cover ring-2 ring-teal-500/60"
                />
              ) : (
                <div className="flex h-24 w-24 items-center justify-center rounded-full bg-teal-600/15 text-teal-600 ring-2 ring-teal-500/30 dark:text-teal-400">
                  <User className="h-10 w-10" />
                </div>
              )}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full bg-teal-600 text-white shadow-md transition hover:bg-teal-500"
                title="Escolher foto"
              >
                <Camera className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {previewAvatar ? 'Trocar foto' : 'Enviar foto'}
              </button>
              {previewAvatar && (
                <button
                  type="button"
                  onClick={() => setPreviewAvatar('')}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remover
                </button>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {/* Nome */}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Nome completo
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Seu nome"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              O primeiro nome será exibido no cabeçalho ao lado da sua foto.
            </p>
          </div>

          {error && <p className="text-xs font-medium text-rose-500">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Salvar
            </button>
          </div>
        </form>

        {/* Alterar senha */}
        <div className="mt-5 space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
          <p className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
            <KeyRound className="h-3.5 w-3.5 text-teal-500" />
            Alterar minha senha
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Nova senha (mín. 6)"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirmar nova senha"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          {pwdError && <p className="text-xs font-medium text-rose-500">{pwdError}</p>}
          {pwdMsg && (
            <p className="flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {pwdMsg}
            </p>
          )}
          <button
            type="button"
            disabled={pwdSaving || !newPassword}
            onClick={() => void handleChangePassword()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {pwdSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Atualizar senha
          </button>
        </div>
      </div>
    </div>
  )
}
