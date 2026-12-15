import { Check, Copy, Mail, MessageCircle, Share2, X } from 'lucide-react'
import { useEffect, useState } from 'react'

export interface ShareMessageModalProps {
  isOpen: boolean
  title?: string
  headline?: string
  recipientName?: string
  recipientEmail?: string
  emailSubject?: string
  initialMessage?: string
  onClose: () => void
}

function normalizeBrPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '').replace(/^0+/, '')
  if (digits.length === 10 || digits.length === 11) return `55${digits}`
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) return digits
  return ''
}

/** Enviar uma mensagem pelo WhatsApp (wa.me), compartilhar ou copiar. Nada é salvo. */
export function ShareMessageModal({
  isOpen,
  title,
  headline,
  recipientEmail,
  emailSubject,
  initialMessage,
  onClose,
}: ShareMessageModalProps) {
  const [phone, setPhone] = useState('')
  const [message, setMessage] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    setPhone('')
    setMessage(initialMessage ?? '')
    setCopied(false)
  }, [isOpen, initialMessage])

  if (!isOpen) return null

  const phoneTyped = phone.replace(/\D/g, '').length > 0
  const number = normalizeBrPhone(phone)
  const phoneValid = !phoneTyped || number !== ''
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  async function copy() {
    try {
      await navigator.clipboard.writeText(message)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = message
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl dark:border dark:border-slate-800 dark:bg-slate-900 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{title || 'Enviar mensagem'}</h2>
            {headline && <p className="text-xs text-slate-500 dark:text-slate-400">{headline}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
          WhatsApp (opcional, com DDD)
        </label>
        <input
          type="tel"
          inputMode="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="(63) 99999-9999"
          className="mb-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        />
        <p className={`mb-3 text-[11px] ${phoneValid ? 'text-slate-400' : 'text-rose-400'}`}>
          {phoneValid
            ? 'Não é salvo. Sem número, o WhatsApp deixa você escolher o contato.'
            : 'Número incompleto: use DDD + número.'}
        </p>

        <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Mensagem</label>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={8}
          className="mb-3 w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        />

        <div className="grid grid-cols-2 gap-2">
          <a
            href={phoneValid ? `https://wa.me/${number}?text=${encodeURIComponent(message)}` : undefined}
            target="_blank"
            rel="noreferrer"
            aria-disabled={!phoneValid}
            className={`col-span-2 inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold text-white ${
              phoneValid ? 'bg-[#25D366] hover:brightness-95' : 'pointer-events-none bg-slate-400'
            }`}
          >
            <MessageCircle className="h-4 w-4" />
            Enviar pelo WhatsApp
          </a>
          <a
            href={`mailto:${encodeURIComponent(recipientEmail || '')}?subject=${encodeURIComponent(
              emailSubject || title || 'SWR Finanças',
            )}&body=${encodeURIComponent(message)}`}
            className="col-span-2 inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-3 py-2.5 text-sm font-bold text-white hover:bg-sky-700"
          >
            <Mail className="h-4 w-4" />
            Enviar por E-mail{recipientEmail ? ` (${recipientEmail})` : ''}
          </a>
          {canShare && (
            <button
              type="button"
              onClick={() => navigator.share({ text: message }).catch(() => {})}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              <Share2 className="h-4 w-4" />
              Compartilhar
            </button>
          )}
          <button
            type="button"
            onClick={copy}
            className={`${canShare ? '' : 'col-span-2 '}inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800`}
          >
            {copied ? <Check className="h-4 w-4 text-teal-500" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copiada!' : 'Copiar mensagem'}
          </button>
        </div>
      </div>
    </div>
  )
}
