import { CalendarDays, StickyNote } from 'lucide-react'
import { useState } from 'react'
import type { Category, FinanceNote, Transaction } from '../types/finance'
import { CalendarView } from './CalendarView'
import { PostItsBoard } from './PostItsBoard'

interface AgendaViewProps {
  transactions: Transaction[]
  categories: Category[]
  monthKey: string
  notes: FinanceNote[]
  onPay: (t: Transaction) => void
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

export function AgendaView({
  transactions,
  categories,
  monthKey,
  notes,
  onPay,
  onSaveNote,
  onDeleteNote,
  onTogglePin,
  onToggleDone,
  onToggleChecklistItem,
  onLaunchAsTransaction,
}: AgendaViewProps) {
  const [tab, setTab] = useState<'calendar' | 'postits'>('calendar')
  const pendingNotesCount = notes.filter((n) => !n.done).length

  return (
    <div className="space-y-5">
      {/* Abas superiores: Calendário | Post-its */}
      <div className="inline-flex rounded-2xl border border-amber-200/80 bg-white/85 p-1.5 shadow-xs backdrop-blur-xs dark:border-amber-400/25 dark:bg-[#0d1424]/80">
        <button
          type="button"
          onClick={() => setTab('calendar')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            tab === 'calendar'
              ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-sm shadow-amber-500/30'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
          }`}
        >
          <CalendarDays className="h-4 w-4" />
          Calendário
        </button>

        <button
          type="button"
          onClick={() => setTab('postits')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            tab === 'postits'
              ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-sm shadow-amber-500/30'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
          }`}
        >
          <StickyNote className="h-4 w-4" />
          Post-its
          {pendingNotesCount > 0 && (
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                tab === 'postits'
                  ? 'bg-slate-950/20 text-slate-950'
                  : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
              }`}
            >
              {pendingNotesCount}
            </span>
          )}
        </button>
      </div>

      {tab === 'calendar' ? (
        <CalendarView
          transactions={transactions}
          categories={categories}
          monthKey={monthKey}
          notes={notes}
          onPay={onPay}
          onLaunchNote={onLaunchAsTransaction}
          onToggleNoteDone={onToggleDone}
        />
      ) : (
        <PostItsBoard
          notes={notes}
          onSaveNote={onSaveNote}
          onDeleteNote={onDeleteNote}
          onTogglePin={onTogglePin}
          onToggleDone={onToggleDone}
          onToggleChecklistItem={onToggleChecklistItem}
          onLaunchAsTransaction={onLaunchAsTransaction}
        />
      )}
    </div>
  )
}
