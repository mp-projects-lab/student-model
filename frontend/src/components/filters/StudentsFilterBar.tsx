import { RotateCcw, Search, X } from 'lucide-react'
import type { StatusFilter } from '../../types/student'
import { DEFAULT_INTENT_OPTIONS, getIntentLabel } from '../../utils/labels'
import { FilterSelect, type FilterSelectOption } from './FilterSelect'

interface StudentsFilterBarProps {
  search: string
  status: StatusFilter
  intent: string
  minPosts: number
  availableIntents: string[]
  onSearchChange: (value: string) => void
  onStatusChange: (value: StatusFilter) => void
  onIntentChange: (value: string) => void
  onMinPostsChange: (value: number) => void
  onResetFilters: () => void
}

const STATUS_OPTIONS: FilterSelectOption<StatusFilter>[] = [
  { value: '', label: 'Todos los estados' },
  { value: 'risk', label: 'Prioritario' },
  { value: 'caution', label: 'Atención' },
  { value: 'safe', label: 'Estable' },
]

const MIN_POSTS_OPTIONS: FilterSelectOption<number>[] = [
  { value: 1, label: '1+ mensajes (todos)' },
  { value: 2, label: '2+ mensajes' },
  { value: 5, label: '5+ mensajes' },
  { value: 10, label: '10+ mensajes' },
]

export function StudentsFilterBar({
  search,
  status,
  intent,
  minPosts,
  availableIntents,
  onSearchChange,
  onStatusChange,
  onIntentChange,
  onMinPostsChange,
  onResetFilters,
}: StudentsFilterBarProps) {
  const intentOptions: FilterSelectOption<string>[] = [
    { value: '', label: 'Todos los enfoques' },
    ...(availableIntents.length > 0
      ? availableIntents
      : DEFAULT_INTENT_OPTIONS
    ).map((option) => ({
      value: option,
      label: getIntentLabel(option),
    })),
  ]

  const hasActiveFilters = Boolean(
    search.trim() || status || intent || minPosts > 1,
  )

  return (
    <div className="px-4 sm:px-5 py-3.5 border-b border-line flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      {/* Barra de búsqueda */}
      <div className="relative w-full lg:flex-1 lg:min-w-[260px] xl:min-w-[310px] lg:max-w-[360px]">
        <Search
          size={14}
          strokeWidth={2}
          className="text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
        />
        <input
          id="search-input"
          type="text"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Buscar estudiante por ID"
          aria-label="Buscar estudiante por ID"
          className="w-full pl-8 pr-7 py-1.5 rounded-md border border-muted bg-surface text-xs text-ink placeholder:text-muted placeholder:font-sans focus:outline-none focus:border-ink font-mono-num"
        />
        {search && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Limpiar búsqueda"
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-ink transition cursor-pointer"
          >
            <X size={13} strokeWidth={2} />
          </button>
        )}
      </div>

      {/* Controles de filtro: grid alineado en móvil/tablet y fila única en escritorio */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-2 text-xs lg:shrink-0">
        {/* Encabezado de filtros en móvil/tablet; en desktop se integra en línea */}
        <div className="flex items-center justify-between lg:contents">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              title="Restablecer filtros"
              className="order-2 lg:order-none inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-line bg-row-hover text-xs font-medium text-ink hover:border-ink transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw size={12} strokeWidth={2} className="shrink-0" />
              <span>Limpiar</span>
            </button>
          )}

          <span className="order-1 lg:order-none text-muted select-none whitespace-nowrap">
            Filtrar por:
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:flex lg:items-center gap-2">
          <FilterSelect
            id="status-select"
            ariaLabel="Filtrar por prioridad"
            value={status}
            options={STATUS_OPTIONS}
            onChange={onStatusChange}
            className="w-full lg:w-[148px]"
          />

          <FilterSelect
            id="intent-select"
            ariaLabel="Filtrar por enfoque"
            value={intent}
            options={intentOptions}
            onChange={onIntentChange}
            className="col-span-2 sm:col-span-1 order-3 sm:order-none w-full lg:w-[168px]"
          />

          <FilterSelect
            id="min-posts-select"
            ariaLabel="Filtrar por cantidad de mensajes"
            value={minPosts}
            options={MIN_POSTS_OPTIONS}
            onChange={onMinPostsChange}
            align="right"
            className="order-2 sm:order-none w-full lg:w-[162px]"
          />
        </div>
      </div>
    </div>
  )
}
