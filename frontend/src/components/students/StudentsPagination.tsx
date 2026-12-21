import { ChevronLeft, ChevronRight, Lightbulb } from 'lucide-react'
import { formatNumber } from '../../utils/formatters'

interface StudentsPaginationProps {
  page: number
  totalPages: number
  totalMatching: number
  onPageChange: (nextPage: number) => void
}

export function StudentsPagination({
  page,
  totalPages,
  totalMatching,
  onPageChange,
}: StudentsPaginationProps) {
  return (
    <div className="px-4 sm:px-5 py-3 border-t border-line flex flex-col md:flex-row md:items-center justify-between gap-2.5 md:gap-4 text-xs text-muted">
      <div className="flex items-start sm:items-center gap-1.5 min-w-0">
        <Lightbulb
          size={14}
          strokeWidth={2}
          className="text-ink shrink-0 mt-0.5 sm:mt-0"
        />
        <span>
          <strong className="text-ink">Tip:</strong> Abre{' '}
          <strong className="text-ink">“Expediente”</strong> para ver el detalle
          del alumno.
        </span>
      </div>

      <div className="flex items-center justify-between md:justify-end gap-3 shrink-0">
        <span className="font-mono-num text-[11px] text-muted whitespace-nowrap">
          {formatNumber(totalMatching)} estudiantes
        </span>

        <span
          className="hidden md:inline-block w-px h-3.5 bg-line shrink-0"
          aria-hidden="true"
        />

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Página anterior"
            className="w-7 h-7 rounded-md border border-line bg-surface text-ink hover:border-ink disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center justify-center transition cursor-pointer"
          >
            <ChevronLeft size={14} strokeWidth={2} />
          </button>
          <span className="text-xs text-muted whitespace-nowrap">
            Pág.{' '}
            <strong className="text-ink font-mono-num">{page}</strong> de{' '}
            <strong className="text-ink font-mono-num">
              {formatNumber(totalPages)}
            </strong>
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Página siguiente"
            className="w-7 h-7 rounded-md border border-line bg-surface text-ink hover:border-ink disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center justify-center transition cursor-pointer"
          >
            <ChevronRight size={14} strokeWidth={2} />
          </button>
        </div>
      </div>
    </div>
  )
}
