import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import type { Category, TransactionType } from '../types/finance'
import { CategoryIcon } from './CategoryIcon'

interface CategoryManagerModalProps {
  isOpen: boolean
  categories: Category[]
  onClose: () => void
  onAddCategory: (name: string, type: TransactionType, color: string) => void
  onToggleCategory: (id: string) => void
}

const COLOR_OPTIONS = [
  '#0f766e',
  '#1d4ed8',
  '#ea580c',
  '#dc2626',
  '#7c3aed',
  '#db2777',
  '#ca8a04',
  '#0284c7',
  '#059669',
  '#64748b',
]

export function CategoryManagerModal({
  isOpen,
  categories,
  onClose,
  onAddCategory,
  onToggleCategory,
}: CategoryManagerModalProps) {
  const [name, setName] = useState('')
  const [type, setType] = useState<TransactionType>('expense')
  const [color, setColor] = useState(COLOR_OPTIONS[0])

  if (!isOpen) return null

  function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    onAddCategory(name.trim(), type, color)
    setName('')
  }

  const expenseCategories = categories.filter((c) => c.type === 'expense')
  const incomeCategories = categories.filter((c) => c.type === 'income')

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-6 shadow-2xl dark:border dark:border-slate-800 dark:bg-slate-900 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Categorias da família
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ative, oculte ou adicione categorias conforme a sua rotina
            </p>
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

        <form
          onSubmit={handleAdd}
          className="mb-6 space-y-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Nova categoria
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              placeholder="Ex: Pets, Assinaturas, Investimento"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <select
              value={type}
              onChange={(e) => setType(e.target.value as TransactionType)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="expense">Despesa</option>
              <option value="income">Ganho</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-6 w-6 rounded-full transition ${
                    color === c
                      ? 'ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-900'
                      : ''
                  }`}
                  style={{ backgroundColor: c }}
                  aria-label={`Cor ${c}`}
                />
              ))}
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Criar
            </button>
          </div>
        </form>

        <div className="space-y-4">
          {[
            { title: 'Despesas', list: expenseCategories },
            { title: 'Ganhos', list: incomeCategories },
          ].map((group) => (
            <div key={group.title}>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {group.title}
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {group.list.map((cat) => (
                  <div
                    key={cat.id}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 ${
                      cat.active
                        ? 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                        : 'border-slate-100 bg-slate-50 opacity-55 dark:border-slate-800/50 dark:bg-slate-950'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white"
                        style={{ backgroundColor: cat.color }}
                      >
                        <CategoryIcon name={cat.icon} className="h-3.5 w-3.5" />
                      </span>
                      <span className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                        {cat.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleCategory(cat.id)}
                      className="ml-2 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                    >
                      {cat.active ? 'Ocultar' : 'Ativar'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
