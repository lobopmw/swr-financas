import { useState } from 'react'
import type { Category, Transaction } from '../types/finance'
import { formatCurrency } from '../utils/format'
import { CategoryIcon } from './CategoryIcon'

interface CategoryBreakdownProps {
  transactions: Transaction[]
  categories: Category[]
  selectedCategoryId: string | null
  onSelectCategory: (categoryId: string | null) => void
  /** Tela larga: gráfico à esquerda e lista à direita. */
  sideBySide?: boolean
}

interface BreakdownItem {
  category: Category
  total: number
  percentage: number
}

function polarToCartesian(cx: number, cy: number, radius: number, angleInDegrees: number) {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180
  return {
    x: cx + radius * Math.cos(angleInRadians),
    y: cy + radius * Math.sin(angleInRadians),
  }
}

function describeDonutSlice(
  cx: number,
  cy: number,
  innerRadius: number,
  outerRadius: number,
  startAngle: number,
  endAngle: number,
): string {
  // Evita colapso quando uma única categoria representa 100%
  const safeEnd = endAngle - startAngle >= 359.9 ? startAngle + 359.9 : endAngle
  const outerStart = polarToCartesian(cx, cy, outerRadius, safeEnd)
  const outerEnd = polarToCartesian(cx, cy, outerRadius, startAngle)
  const innerStart = polarToCartesian(cx, cy, innerRadius, startAngle)
  const innerEnd = polarToCartesian(cx, cy, innerRadius, safeEnd)
  const largeArcFlag = safeEnd - startAngle <= 180 ? '0' : '1'

  return [
    'M',
    outerStart.x,
    outerStart.y,
    'A',
    outerRadius,
    outerRadius,
    0,
    largeArcFlag,
    0,
    outerEnd.x,
    outerEnd.y,
    'L',
    innerStart.x,
    innerStart.y,
    'A',
    innerRadius,
    innerRadius,
    0,
    largeArcFlag,
    1,
    innerEnd.x,
    innerEnd.y,
    'Z',
  ].join(' ')
}

export function CategoryBreakdown({
  transactions,
  categories,
  selectedCategoryId,
  onSelectCategory,
  sideBySide = false,
}: CategoryBreakdownProps) {
  const [hoveredCategoryId, setHoveredCategoryId] = useState<string | null>(null)

  const expenseTransactions = transactions.filter((t) => t.type === 'expense')
  const totalExpenses = expenseTransactions.reduce((sum, t) => sum + t.amount, 0)

  const categoryMap = new Map(categories.map((c) => [c.id, c]))
  const totalsByCategory = new Map<string, number>()

  for (const t of expenseTransactions) {
    totalsByCategory.set(t.categoryId, (totalsByCategory.get(t.categoryId) ?? 0) + t.amount)
  }

  const items: BreakdownItem[] = Array.from(totalsByCategory.entries())
    .map(([categoryId, total]) => {
      const category = categoryMap.get(categoryId) ?? {
        id: categoryId,
        name: 'Outros Gastos',
        type: 'expense' as const,
        color: '#64748b',
        icon: 'tag' as const,
        active: true,
      }
      return {
        category,
        total,
        percentage: totalExpenses > 0 ? (total / totalExpenses) * 100 : 0,
      }
    })
    .sort((a, b) => b.total - a.total)

  const activeId = selectedCategoryId ?? hoveredCategoryId
  const activeItem = activeId ? items.find((i) => i.category.id === activeId) ?? null : null

  const cx = 140
  const cy = 140
  const baseInnerR = 76
  const baseOuterR = 112
  const expandedOuterR = 124
  const gapDegrees = items.length > 1 ? 1.8 : 0

  let currentAngle = 0
  const slices = items.map((item) => {
    const sweep = (item.percentage / 100) * 360
    const startAngle = currentAngle + gapDegrees / 2
    const endAngle = currentAngle + sweep - gapDegrees / 2
    const midAngle = currentAngle + sweep / 2
    currentAngle += sweep

    // Garante que fatias muito pequenas continuem visíveis
    const safeEnd = endAngle > startAngle ? endAngle : startAngle + 0.5

    return {
      ...item,
      startAngle,
      endAngle: safeEnd,
      midAngle,
    }
  })

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-[#0d1424]">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Gastos por categoria
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Clique em uma fatia para destacar e filtrar a lista
          </p>
        </div>
        {selectedCategoryId && (
          <button
            type="button"
            onClick={() => onSelectCategory(null)}
            className="rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700 transition hover:bg-teal-100 dark:bg-teal-500/15 dark:text-teal-300 dark:hover:bg-teal-500/25"
          >
            Ver todas
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
          Nenhum gasto registrado neste mês ainda.
        </div>
      ) : (
        <div
          className={
            sideBySide
              ? 'grid grid-cols-1 items-start gap-5 lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-10'
              : 'space-y-5'
          }
        >
          {/* Gráfico Donut interativo grande */}
          <div className="flex justify-center py-1">
            <div className="relative h-60 w-60 sm:h-72 sm:w-72 2xl:h-80 2xl:w-80">
              <svg
                viewBox="0 0 280 280"
                className="h-full w-full overflow-visible select-none"
                role="img"
                aria-label="Gráfico de gastos por categoria"
              >
                {slices.map((slice) => {
                  const isSelected = selectedCategoryId === slice.category.id
                  const isHovered = hoveredCategoryId === slice.category.id
                  const isHighlighted = isSelected || (selectedCategoryId === null && isHovered)
                  const isDimmed =
                    selectedCategoryId !== null
                      ? !isSelected
                      : hoveredCategoryId !== null && !isHovered

                  const outerR = isHighlighted ? expandedOuterR : baseOuterR
                  const innerR = isHighlighted ? baseInnerR - 2 : baseInnerR

                  // Deslocamento radial suave ("explode") para a fatia destacada
                  const popDistance = isSelected ? 8 : isHovered ? 4 : 0
                  const midRad = ((slice.midAngle - 90) * Math.PI) / 180
                  const tx = Math.cos(midRad) * popDistance
                  const ty = Math.sin(midRad) * popDistance

                  const pathData = describeDonutSlice(
                    cx,
                    cy,
                    innerR,
                    outerR,
                    slice.startAngle,
                    slice.endAngle,
                  )

                  return (
                    <path
                      key={slice.category.id}
                      d={pathData}
                      fill={slice.category.color}
                      opacity={isDimmed ? 0.16 : 1}
                      style={{
                        transform: `translate(${tx}px, ${ty}px)`,
                        transition: 'all 240ms cubic-bezier(0.22, 1, 0.36, 1)',
                        filter: isSelected
                          ? `drop-shadow(0 6px 14px ${slice.category.color}55)`
                          : 'none',
                      }}
                      className="cursor-pointer outline-none"
                      onMouseEnter={() => setHoveredCategoryId(slice.category.id)}
                      onMouseLeave={() => setHoveredCategoryId(null)}
                      onClick={() =>
                        onSelectCategory(isSelected ? null : slice.category.id)
                      }
                    />
                  )
                })}
              </svg>

              {/* Centro interativo bem espaçado */}
              <button
                type="button"
                onClick={() => selectedCategoryId && onSelectCategory(null)}
                className={`absolute inset-[27%] flex flex-col items-center justify-center rounded-full px-2 text-center transition ${
                  selectedCategoryId ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                {activeItem ? (
                  <>
                    <span
                      className="mb-1 inline-block h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: activeItem.category.color }}
                    />
                    <span className="line-clamp-2 max-w-[120px] text-[11px] font-semibold leading-tight text-slate-600 dark:text-slate-300">
                      {activeItem.category.name}
                    </span>
                    <span className="mt-0.5 text-base font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-lg">
                      {formatCurrency(activeItem.total)}
                    </span>
                    <span className="mt-0.5 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {activeItem.percentage.toFixed(1).replace('.', ',')}%
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Total gasto
                    </span>
                    <span className="mt-1 text-lg font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-xl">
                      {formatCurrency(totalExpenses)}
                    </span>
                    <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {items.length} {items.length === 1 ? 'categoria' : 'categorias'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Lista sincronizada com o gráfico */}
          <ul className={sideBySide ? 'grid gap-x-6 gap-y-1 xl:grid-cols-2' : 'space-y-2'}>
            {items.map((item) => {
              const isSelected = selectedCategoryId === item.category.id
              const isDimmed = selectedCategoryId !== null && !isSelected

              return (
                <li key={item.category.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setHoveredCategoryId(item.category.id)}
                    onMouseLeave={() => setHoveredCategoryId(null)}
                    onClick={() =>
                      onSelectCategory(isSelected ? null : item.category.id)
                    }
                    className={`w-full rounded-xl p-2.5 text-left transition duration-200 ${
                      isSelected
                        ? 'bg-slate-100 ring-1 ring-teal-500/60 dark:bg-slate-800 dark:ring-teal-400/50'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    } ${isDimmed ? 'opacity-40 hover:opacity-85' : 'opacity-100'}`}
                  >
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white"
                          style={{ backgroundColor: item.category.color }}
                        >
                          <CategoryIcon name={item.category.icon} className="h-3.5 w-3.5" />
                        </span>
                        <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                          {item.category.name}
                        </span>
                      </div>
                      <div className="shrink-0 text-right">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {formatCurrency(item.total)}
                        </span>
                        <span className="ml-1.5 text-xs text-slate-500 dark:text-slate-400">
                          {item.percentage.toFixed(1).replace('.', ',')}%
                        </span>
                      </div>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${item.percentage}%`,
                          backgroundColor: item.category.color,
                        }}
                      />
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
