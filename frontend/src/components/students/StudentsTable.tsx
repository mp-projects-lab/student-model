import { AlertCircle, FileText, RefreshCw } from 'lucide-react'
import type { StudentListItem } from '../../types/student'
import { formatPercent } from '../../utils/formatters'
import {
  getCourseLabel,
  getEmotionLabel,
  getIntentLabel,
} from '../../utils/labels'
import { getStatusInfo } from '../../utils/status'
import { StatusBadge } from './StatusBadge'

interface StudentsTableProps {
  students: StudentListItem[]
  isLoading: boolean
  error: string | null
  onSelectStudent: (studentId: string) => void
  onRetry: () => void
}

export function StudentsTable({
  students,
  isLoading,
  error,
  onSelectStudent,
  onRetry,
}: StudentsTableProps) {
  const showSkeleton = isLoading && students.length === 0

  return (
    <div className="overflow-x-auto min-h-[360px]">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-line text-[11px] uppercase tracking-wider text-muted">
            <th className="py-3.5 px-4 font-medium whitespace-nowrap">
              ID Estudiante
            </th>
            <th className="py-3.5 px-3 font-medium whitespace-nowrap">Curso</th>
            <th className="py-3.5 px-3 font-medium whitespace-nowrap">
              Prioridad
            </th>
            <th
              className="py-3.5 px-3 font-medium whitespace-nowrap"
              title="Porcentaje promedio de malestar del alumno"
            >
              Malestar
            </th>
            <th className="py-3.5 px-3 font-medium whitespace-nowrap">
              Emoción
            </th>
            <th
              className="py-3.5 px-3 font-medium whitespace-nowrap"
              title="Porcentaje de participación del alumno"
            >
              Participación
            </th>
            <th
              className="py-3.5 px-3 font-medium whitespace-nowrap"
              title="Porcentaje de enfoque cognitivo del alumno"
            >
              Enfoque
            </th>
            <th className="py-3.5 px-4 font-medium text-right whitespace-nowrap">
              Detalle
            </th>
          </tr>
        </thead>

        <tbody
          className={`divide-y divide-line text-xs transition-opacity duration-200 ${
            isLoading && students.length > 0 ? 'opacity-55' : 'opacity-100'
          }`}
        >
          {showSkeleton &&
            Array.from({ length: 5 }).map((_, index) => (
              <tr key={index} className="animate-pulse">
                {Array.from({ length: 8 }).map((__, colIndex) => (
                  <td key={colIndex} className="py-4 px-4">
                    <div className="h-3.5 rounded bg-line/80 w-20" />
                  </td>
                ))}
              </tr>
            ))}

          {!showSkeleton && error && students.length === 0 && (
            <tr>
              <td colSpan={8} className="py-16 px-5 text-center">
                <div className="inline-flex flex-col items-center gap-3 text-xs">
                  <div className="inline-flex items-center gap-2 text-risk font-medium">
                    <AlertCircle size={16} />
                    <span>Error al cargar estudiantes: {error}</span>
                  </div>
                  <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface text-ink font-medium hover:border-ink transition cursor-pointer"
                  >
                    <RefreshCw size={13} />
                    <span>Reintentar</span>
                  </button>
                </div>
              </td>
            </tr>
          )}

          {!showSkeleton && !error && students.length === 0 && (
            <tr>
              <td colSpan={8} className="py-16 text-center text-xs text-muted">
                No se encontraron estudiantes con los filtros seleccionados.
              </td>
            </tr>
          )}

          {!showSkeleton &&
            students.map((student) => {
              const { behavioral, affective, cognitive } = student.dimensions
              const statusInfo = getStatusInfo(affective.avg_distress_pct)

              return (
                <tr
                  key={student.student_id}
                  onClick={() => onSelectStudent(student.student_id)}
                  className="hover:bg-row-hover transition cursor-pointer"
                >
                  <td
                    className="py-4 px-4 font-mono-num text-[11px] font-semibold text-ink whitespace-nowrap"
                    title={student.student_id}
                  >
                    {student.student_id}
                  </td>
                  <td className="py-4 px-3 text-ink whitespace-nowrap">
                    {getCourseLabel(student.course_type)}
                  </td>
                  <td className="py-4 px-3 whitespace-nowrap">
                    <StatusBadge distressPct={affective.avg_distress_pct} />
                  </td>
                  <td
                    className="py-4 px-3 font-mono-num whitespace-nowrap"
                    title={`Malestar promedio del alumno: ${formatPercent(affective.avg_distress_pct)}`}
                  >
                    <span className={`font-bold ${statusInfo.textClass}`}>
                      {formatPercent(affective.avg_distress_pct)}
                    </span>
                  </td>
                  <td className="py-4 px-3 text-ink whitespace-nowrap">
                    {getEmotionLabel(affective.primary_emotion)}
                  </td>
                  <td
                    className="py-4 px-3 font-mono-num whitespace-nowrap"
                    title={`${behavioral.total_posts} mensajes · ${behavioral.unique_active_days} días activos`}
                  >
                    <span className="font-semibold text-ink">
                      {formatPercent(behavioral.engagement_score_pct)}
                    </span>
                  </td>
                  <td
                    className="py-4 px-3 font-mono-num whitespace-nowrap"
                    title={getIntentLabel(cognitive.primary_intent)}
                  >
                    <span className="font-semibold text-ink">
                      {formatPercent(cognitive.cognitive_mastery_pct)}
                    </span>
                  </td>
                  <td className="py-4 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation()
                        onSelectStudent(student.student_id)
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface text-xs font-semibold text-ink hover:border-ink transition cursor-pointer"
                    >
                      <FileText
                        size={14}
                        strokeWidth={2}
                        className="text-muted"
                      />
                      <span>Expediente</span>
                    </button>
                  </td>
                </tr>
              )
            })}
        </tbody>
      </table>
    </div>
  )
}
