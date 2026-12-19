import {
  BellRing,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  Circle,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  Send,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { fromCents, toCents } from '../logic/hiddenExpenses'
import type { FinanceNote, NoteChecklistItem, NoteColor } from '../types/finance'
import { formatCurrency } from '../utils/format'

interface PostItsBoardProps {
  notes: FinanceNote[]
  onSaveNote: (
    data: Omit<FinanceNote, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string,
  ) => void
  onDeleteNote: (id: string) => void
  onTogglePin: (id: string) => void
  onToggleDone: (id: string) => void
  onToggleChecklistItem: (noteId: string, itemId: string) => void
  onLaunchAsTransaction: (note: FinanceNote) => void
}

type StatusFilter = 'pending' | 'all' | 'done'

const COLOR_STYLES: Record<
  NoteColor,
  {
    label: string
    bar: string
    card: string
    badge: string
    dot: string
  }
> = {
  amber: {
    label: 'Âmbar (Contas)',
    bar: 'from-amber-400 to-orange-500',
    card: 'border-amber-300/60 bg-amber-50/70 dark:border-amber-400/35 dark:bg-[#1f1608]/80',
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    dot: 'bg-amber-400',
  },
  sky: {
    label: 'Azul (Compras)',
    bar: 'from-sky-400 to-blue-500',
    card: 'border-sky-300/60 bg-sky-50/70 dark:border-sky-400/35 dark:bg-[#091a2e]/80',
    badge: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    dot: 'bg-sky-400',
  },
  emerald: {
    label: 'Verde (Casa)',
    bar: 'from-emerald-400 to-teal-500',
    card: 'border-emerald-300/60 bg-emerald-50/70 dark:border-emerald-400/35 dark:bg-[#071f18]/80',
    badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    dot: 'bg-emerald-400',
  },
  violet: {
    label: 'Roxo (Viagem/Docs)',
    bar: 'from-violet-400 to-purple-500',
    card: 'border-violet-300/60 bg-violet-50/70 dark:border-violet-400/35 dark:bg-[#190d2e]/80',
    badge: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
    dot: 'bg-violet-400',
  },
  rose: {
    label: 'Rosa (Urgente)',
    bar: 'from-rose-400 to-pink-500',
    card: 'border-rose-300/60 bg-rose-50/70 dark:border-rose-400/35 dark:bg-[#240a14]/80',
    badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
    dot: 'bg-rose-400',
  },
}

const CATEGORY_PRESETS = [
  'Contas & Impostos',
  'Compras & PC',
  'Casa & Melhorias',
  'Viagens & Docs',
  'Carro',
  'Família',
]

function parseBrNumber(raw: string): number {
  const clean = raw.replace(/\./g, '').replace(',', '.').trim()
  const num = Number(clean)
  return Number.isFinite(num) ? num : NaN
}

export function PostItsBoard({
  notes,
  onSaveNote,
  onDeleteNote,
  onTogglePin,
  onToggleDone,
  onToggleChecklistItem,
  onLaunchAsTransaction,
}: PostItsBoardProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('pending')
  const [colorFilter, setColorFilter] = useState<NoteColor | 'all'>('all')

  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [color, setColor] = useState<NoteColor>('amber')
  const [categoryLabel, setCategoryLabel] = useState('')
  const [targetLabel, setTargetLabel] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [alertTwoWeeksBefore, setAlertTwoWeeksBefore] = useState(true)
  const [estimatedInput, setEstimatedInput] = useState('')
  const [pinned, setPinned] = useState(false)
  const [checklistText, setChecklistText] = useState('')

  const pendingCount = useMemo(() => notes.filter((n) => !n.done).length, [notes])
  const doneCount = useMemo(() => notes.filter((n) => n.done).length, [notes])
  const totalPendingCents = useMemo(
    () => notes.filter((n) => !n.done).reduce((s, n) => s + (n.estimatedCents ?? 0), 0),
    [notes],
  )

  const filteredNotes = useMemo(() => {
    return notes
      .filter((n) => {
        if (statusFilter === 'pending' && n.done) return false
        if (statusFilter === 'done' && !n.done) return false
        if (colorFilter !== 'all' && n.color !== colorFilter) return false
        return true
      })
      .sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
        return b.updatedAt.localeCompare(a.updatedAt)
      })
  }, [notes, statusFilter, colorFilter])

  function resetForm() {
    setEditingId(null)
    setTitle('')
    setBody('')
    setColor('amber')
    setCategoryLabel('')
    setTargetLabel('')
    setDueDate('')
    setAlertTwoWeeksBefore(true)
    setEstimatedInput('')
    setPinned(false)
    setChecklistText('')
  }

  function openEdit(note: FinanceNote) {
    setEditingId(note.id)
    setTitle(note.title)
    setBody(note.body ?? '')
    setColor(note.color)
    setCategoryLabel(note.categoryLabel ?? '')
    setTargetLabel(note.targetLabel ?? '')
    setDueDate(note.dueDate ?? '')
    setAlertTwoWeeksBefore(note.alertTwoWeeksBefore ?? true)
    setEstimatedInput(
      note.estimatedCents ? fromCents(note.estimatedCents).toFixed(2).replace('.', ',') : '',
    )
    setPinned(note.pinned)
    setChecklistText(note.checklist.map((c) => c.text).join('\n'))
    setShowForm(true)
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle) return

    const estVal = estimatedInput.trim() ? parseBrNumber(estimatedInput) : NaN
    const estimatedCents = Number.isFinite(estVal) && estVal > 0 ? toCents(estVal) : undefined

    const existing = editingId ? notes.find((n) => n.id === editingId) : null
    const existingByText = new Map((existing?.checklist ?? []).map((c) => [c.text.trim(), c]))

    const checklist: NoteChecklistItem[] = checklistText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((text) => {
        const prev = existingByText.get(text)
        return prev
          ? prev
          : { id: crypto.randomUUID(), text, done: false }
      })

    onSaveNote(
      {
        title: cleanTitle,
        body: body.trim() || undefined,
        color,
        categoryLabel: categoryLabel.trim() || undefined,
        targetLabel: targetLabel.trim() || undefined,
        dueDate: dueDate && /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? dueDate : undefined,
        alertTwoWeeksBefore:
          dueDate && /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? alertTwoWeeksBefore : false,
        estimatedCents,
        pinned,
        done: existing?.done ?? false,
        checklist,
      },
      editingId ?? undefined,
    )
    setShowForm(false)
    resetForm()
  }

  return (
    <div className="space-y-5">
      {/* Barra de filtros + Total estimado + Botão Novo Post-it */}
      <section className="flex flex-col gap-3 rounded-2xl border border-amber-200/80 bg-white p-4 shadow-xs dark:border-amber-500/25 dark:bg-[#0d1424] lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-white/5">
            {(
              [
                { id: 'pending' as const, label: `Pendentes (${pendingCount})` },
                { id: 'all' as const, label: `Todos (${notes.length})` },
                { id: 'done' as const, label: `Concluídos (${doneCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  statusFilter === tab.id
                    ? 'bg-amber-500 text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 pl-1">
            <button
              type="button"
              onClick={() => setColorFilter('all')}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                colorFilter === 'all'
                  ? 'bg-slate-800 text-white dark:bg-white dark:text-slate-950'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300'
              }`}
            >
              Todas cores
            </button>
            {(Object.keys(COLOR_STYLES) as NoteColor[]).map((c) => (
              <button
                key={c}
                type="button"
                title={COLOR_STYLES[c].label}
                onClick={() => setColorFilter((cur) => (cur === c ? 'all' : c))}
                className={`h-5 w-5 rounded-full transition ${COLOR_STYLES[c].dot} ${
                  colorFilter === c
                    ? 'scale-115 ring-2 ring-white ring-offset-2 ring-offset-slate-900'
                    : 'opacity-70 hover:opacity-100'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {totalPendingCents > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-1.5 text-xs">
              <span className="text-slate-600 dark:text-amber-200/80">Total estimado pendente: </span>
              <strong className="tabular-nums text-amber-800 dark:text-amber-300">
                {formatCurrency(fromCents(totalPendingCents))}
              </strong>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              resetForm()
              setShowForm(true)
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-amber-500/25 transition hover:from-amber-400 hover:to-orange-500"
          >
            <Plus className="h-4 w-4" />
            Novo Post-it
          </button>
        </div>
      </section>

      {/* Formulário de criação / edição */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-amber-400/50 bg-white p-5 shadow-xs dark:border-amber-500/35 dark:bg-[#0d1424]"
        >
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingId ? 'Editar Post-it' : 'Novo Post-it financeiro'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ex: Pagar IPVA 2026 Duster, Upgrade PC (Gabinete + GPU), Câmeras de segurança, Visto USA 2027.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowForm(false)
                resetForm()
              }}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Título do lembrete *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Pagar IPVA 2026 — Duster"
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Valor estimado (opcional)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={estimatedInput}
                onChange={(e) => setEstimatedInput(e.target.value)}
                placeholder="Ex: 2850,00"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Quando? (texto livre · opcional)
              </label>
              <input
                type="text"
                value={targetLabel}
                onChange={(e) => setTargetLabel(e.target.value)}
                placeholder="Ex: Mar/2026, 2027, Urgente"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Incluir no Calendário (data exata · opcional)
              </label>
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => {
                    const val = e.target.value
                    setDueDate(val)
                    if (val) setAlertTwoWeeksBefore(true)
                  }}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
                />
                {dueDate && (
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                    <input
                      type="checkbox"
                      checked={alertTwoWeeksBefore}
                      onChange={(e) => setAlertTwoWeeksBefore(e.target.checked)}
                      className="h-4 w-4 rounded border-amber-400 text-amber-500"
                    />
                    <BellRing className="h-3.5 w-3.5" />
                    Avisar 2 semanas antes (14 dias)
                  </label>
                )}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Etiqueta (opcional)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORY_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCategoryLabel((cur) => (cur === preset ? '' : preset))}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      categoryLabel === preset
                        ? 'bg-amber-500 text-slate-950'
                        : 'border border-slate-200 bg-slate-50 text-slate-600 hover:border-amber-400 dark:border-slate-700 dark:bg-[#070c18] dark:text-slate-300'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Cor do Post-it
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {(Object.keys(COLOR_STYLES) as NoteColor[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                      color === c
                        ? 'border-amber-400 bg-amber-500/15 text-slate-900 dark:text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-[#070c18] dark:text-slate-300'
                    }`}
                  >
                    <span className={`h-3 w-3 rounded-full ${COLOR_STYLES[c].dot}`} />
                    {COLOR_STYLES[c].label.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Observação (opcional)
              </label>
              <textarea
                rows={3}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Detalhes extras, loja, site, lembrete..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Checklist (1 item por linha · opcional)
              </label>
              <textarea
                rows={3}
                value={checklistText}
                onChange={(e) => setChecklistText(e.target.value)}
                placeholder={'Gabinete Gamer\nPlaca de vídeo GPU\nCâmeras Wi-Fi'}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-[#070c18] dark:text-white"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-amber-500"
              />
              Fixar este Post-it no topo
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false)
                  resetForm()
                }}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                {editingId ? 'Salvar alterações' : 'Colar Post-it'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Grid de Post-its */}
      {filteredNotes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-amber-300/60 bg-white/60 p-10 text-center dark:border-amber-500/25 dark:bg-[#0d1424]/70">
          <StickyNote className="mx-auto h-10 w-10 text-amber-400/80" />
          <p className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
            {notes.length === 0
              ? 'Nenhum Post-it colado ainda'
              : 'Nenhum Post-it neste filtro'}
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
            Anote aqui obrigações futuras (IPVA, Visto 2027), compras planejadas (Gabinete, GPU,
            Câmeras) e lembretes da família. Tudo fica sincronizado no PC e no celular.
          </p>
          {notes.length === 0 && (
            <button
              type="button"
              onClick={() => {
                resetForm()
                setShowForm(true)
              }}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
            >
              <Plus className="h-4 w-4" />
              Criar primeiro Post-it
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredNotes.map((note) => {
            const st = COLOR_STYLES[note.color] ?? COLOR_STYLES.amber
            const checkDoneCount = note.checklist.filter((c) => c.done).length
            return (
              <article
                key={note.id}
                className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border p-5 shadow-xs backdrop-blur-md transition ${st.card} ${
                  note.done ? 'opacity-65' : ''
                }`}
              >
                {/* Faixa colorida superior estilo Post-it */}
                <div className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${st.bar}`} />

                <div className="space-y-3 pt-1">
                  {/* Topo: Etiquetas + Ações rápidas */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {note.categoryLabel && (
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${st.badge}`}>
                          {note.categoryLabel}
                        </span>
                      )}
                      {note.targetLabel && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/10 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-white/10 dark:text-slate-200">
                          <CalendarClock className="h-3 w-3" />
                          {note.targetLabel}
                        </span>
                      )}
                      {note.dueDate && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-200">
                          <CalendarDays className="h-3 w-3" />
                          {note.dueDate.split('-').reverse().join('/')}
                          {note.alertTwoWeeksBefore !== false && (
                            <BellRing className="ml-0.5 h-2.5 w-2.5 text-amber-500" />
                          )}
                        </span>
                      )}
                      {note.done && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          <Check className="h-3 w-3" />
                          Concluído
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => onTogglePin(note.id)}
                        title={note.pinned ? 'Desafixar' : 'Fixar no topo'}
                        className={`rounded-lg p-1.5 transition ${
                          note.pinned
                            ? 'bg-amber-500/20 text-amber-500'
                            : 'text-slate-400 hover:bg-white/10 hover:text-slate-200'
                        }`}
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(note)}
                        title="Editar"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-slate-200"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Excluir o Post-it "${note.title}"?`)) {
                            onDeleteNote(note.id)
                          }
                        }}
                        title="Excluir"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Título e Valor estimado */}
                  <div>
                    <h3
                      className={`text-base font-extrabold leading-snug text-slate-900 dark:text-white ${
                        note.done ? 'line-through' : ''
                      }`}
                    >
                      {note.title}
                    </h3>
                    {note.estimatedCents != null && note.estimatedCents > 0 && (
                      <p className="mt-1 text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">
                        {formatCurrency(fromCents(note.estimatedCents))}
                      </p>
                    )}
                  </div>

                  {/* Observação */}
                  {note.body && (
                    <p className="whitespace-pre-line text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {note.body}
                    </p>
                  )}

                  {/* Checklist interativo */}
                  {note.checklist.length > 0 && (
                    <div className="space-y-1.5 rounded-xl bg-white/50 p-2.5 dark:bg-black/20">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Checklist ({checkDoneCount}/{note.checklist.length})
                      </p>
                      {note.checklist.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onToggleChecklistItem(note.id, item.id)}
                          className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left text-xs transition hover:bg-white/60 dark:hover:bg-white/5"
                        >
                          {item.done ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                          ) : (
                            <Circle className="h-4 w-4 shrink-0 text-slate-400" />
                          )}
                          <span
                            className={
                              item.done
                                ? 'text-slate-400 line-through'
                                : 'font-medium text-slate-800 dark:text-slate-200'
                            }
                          >
                            {item.text}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Rodapé: Lançar no mês + Concluir */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-900/10 pt-3 dark:border-white/10">
                  {!note.done ? (
                    <button
                      type="button"
                      onClick={() => onLaunchAsTransaction(note)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-slate-800 dark:bg-white/15 dark:hover:bg-white/25"
                    >
                      <Send className="h-3 w-3" />
                      Lançar no mês
                    </button>
                  ) : (
                    <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                      Finalizado
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => onToggleDone(note.id)}
                    className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:bg-black/5 dark:text-slate-300 dark:hover:bg-white/10"
                  >
                    {note.done ? (
                      <>
                        <RotateCcw className="h-3 w-3" />
                        Reabrir
                      </>
                    ) : (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Concluir
                      </>
                    )}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
