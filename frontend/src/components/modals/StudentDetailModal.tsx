import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  Info,
  Loader2,
  MessageSquare,
  RefreshCw,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useStudentDetail } from '../../hooks/useStudentDetail'
import type {
  RadarMetric,
  StatusFilter,
  StudentListItem,
} from '../../types/student'
import {
  formatDateTime,
  formatNumber,
  formatPercent,
  formatShortDate,
} from '../../utils/formatters'
import {
  getCourseLabel,
  getEmotionLabel,
  getIntentLabel,
} from '../../utils/labels'
import {
  getCognitiveLevelLabel,
  getHighlightedPost,
  getIntentTeacherDescription,
  getParticipationLevelLabel,
  getTrendSummary,
} from '../../utils/pedagogical'
import { getStatusInfo } from '../../utils/status'
import { TimelineChart } from '../charts/TimelineChart'
import { FilterSelect, type FilterSelectOption } from '../filters/FilterSelect'
import { StatusBadge } from '../students/StatusBadge'
import { ForumPostCard } from './ForumPostCard'

type ModalTab = 'resumen' | 'mensajes'

const POST_STATUS_OPTIONS: FilterSelectOption<StatusFilter>[] = [
  { value: '', label: 'Todos los mensajes' },
  { value: 'risk', label: 'Prioritario' },
  { value: 'caution', label: 'Atención' },
  { value: 'safe', label: 'Estable' },
]

interface StudentDetailModalProps {
  studentId: string
  previewStudent: StudentListItem | null
  courseRadars: Record<string, RadarMetric[]>
  currentIndex: number
  totalInPage: number
  onNavigatePrev: () => void
  onNavigateNext: () => void
  onClose: () => void
}

function getCourseAvgByDimension(
  radar: RadarMetric[],
  dimension: string,
): number | undefined {
  return radar.find((metric) => metric.dimension === dimension)?.score
}

export function StudentDetailModal({
  studentId,
  previewStudent,
  courseRadars,
  currentIndex,
  totalInPage,
  onNavigatePrev,
  onNavigateNext,
  onClose,
}: StudentDetailModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('resumen')
  const [selectedPostIdx, setSelectedPostIdx] = useState(0)
  const [postStatusFilter, setPostStatusFilter] = useState<StatusFilter>('')
  const [copiedStudentId, setCopiedStudentId] = useState<string | null>(null)
  const copyTimeoutRef = useRef<number | null>(null)
  const postCardRefs = useRef<Record<number, HTMLDivElement | null>>({})
  const contentRef = useRef<HTMLDivElement | null>(null)

  const copiedId = copiedStudentId === studentId

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current)
      }
    }
  }, [])

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(studentId)
      setCopiedStudentId(studentId)
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current)
      }
      copyTimeoutRef.current = window.setTimeout(() => {
        setCopiedStudentId(null)
        copyTimeoutRef.current = null
      }, 1800)
    } catch {
      // Ignorar si el navegador no permite acceso al portapapeles
    }
  }

  const { student: detailedStudent, isLoading, error, refetch } =
    useStudentDetail(studentId)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.scrollTop = 0
    }
  }, [activeTab])

  const student = detailedStudent ?? previewStudent
  const timeline = detailedStudent?.timeline ?? []
  const hasMultiplePosts = timeline.length >= 2
  const safePostIdx = selectedPostIdx < timeline.length ? selectedPostIdx : 0

  const filteredPosts = timeline
    .map((post, index) => ({ ...post, originalIndex: index }))
    .filter(
      (post) =>
        !postStatusFilter ||
        getStatusInfo(post.distress_pct).key === postStatusFilter,
    )

  const handleSelectChartPoint = (index: number) => {
    setSelectedPostIdx(index)

    const clickedPost = timeline[index]
    if (
      clickedPost &&
      postStatusFilter &&
      getStatusInfo(clickedPost.distress_pct).key !== postStatusFilter
    ) {
      setPostStatusFilter('')
    }

    window.requestAnimationFrame(() => {
      postCardRefs.current[index]?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      })
    })
  }

  const courseAvgRadar = student
    ? (courseRadars[student.course_type] ?? courseRadars.ALL ?? [])
    : []

  const behavioral = student?.dimensions.behavioral
  const affective = student?.dimensions.affective
  const cognitive = student?.dimensions.cognitive
  const statusInfo = affective
    ? getStatusInfo(affective.avg_distress_pct)
    : null

  const courseLabel = student ? getCourseLabel(student.course_type) : ''
  const emotionLabel = affective
    ? getEmotionLabel(affective.primary_emotion)
    : ''
  const highlightedPost = getHighlightedPost(timeline)
  const trendSummary = getTrendSummary(timeline)

  const avgDistress = getCourseAvgByDimension(
    courseAvgRadar,
    'Distress Risk',
  )
  const avgEngagement = getCourseAvgByDimension(
    courseAvgRadar,
    'Behavioral Engagement',
  )
  const avgCognitive = getCourseAvgByDimension(
    courseAvgRadar,
    'Cognitive Depth',
  )

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-student-id"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="bg-surface border border-line rounded-2xl w-full max-w-4xl sm:h-[85vh] max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Encabezado */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-line space-y-2.5 shrink-0">
          {/* Fila 1: Título (+ estado en desktop) y botón Cerrar */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <h2
                id="modal-student-id"
                className="text-base font-bold text-ink leading-tight truncate"
              >
                Expediente del estudiante
              </h2>
              {affective && (
                <span className="hidden sm:inline-flex">
                  <StatusBadge distressPct={affective.avg_distress_pct} />
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar expediente"
              className="inline-flex items-center gap-1.5 p-1.5 sm:px-3 sm:py-1.5 rounded-lg border border-line text-xs font-medium text-ink hover:border-ink transition cursor-pointer shrink-0"
            >
              <span className="hidden sm:inline">Cerrar</span>
              <X size={14} strokeWidth={2} />
            </button>
          </div>

          {/* Fila 2: Metadatos a ancho completo */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 sm:gap-x-2.5 sm:gap-y-1.5 text-xs text-muted">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 sm:contents">
              {affective && (
                <span className="inline-flex sm:hidden">
                  <StatusBadge distressPct={affective.avg_distress_pct} />
                </span>
              )}

              {courseLabel && (
                <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                  <BookOpen
                    size={13}
                    strokeWidth={2}
                    className="text-muted shrink-0"
                  />
                  <span>{courseLabel}</span>
                </span>
              )}

              {courseLabel && student && (
                <span
                  className="hidden sm:inline-block w-px h-3 bg-line shrink-0"
                  aria-hidden="true"
                />
              )}

              {student && (
                <span
                  className="inline-flex items-center gap-1.5"
                  title={formatDateTime(student.last_updated)}
                >
                  <Calendar
                    size={13}
                    strokeWidth={2}
                    className="text-muted shrink-0"
                  />
                  <span>
                    <span className="hidden sm:inline">Última actividad: </span>
                    <span className="font-mono-num text-ink font-medium">
                      {formatShortDate(student.last_updated)}
                    </span>
                  </span>
                </span>
              )}
            </div>

            {(courseLabel || student) && (
              <span
                className="hidden sm:inline-block w-px h-3 bg-line shrink-0"
                aria-hidden="true"
              />
            )}

            <button
              type="button"
              onClick={handleCopyId}
              title={copiedId ? 'ID copiado' : `Copiar ID: ${studentId}`}
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-2 py-1 sm:py-0.5 rounded-md border border-line bg-row-hover text-[11px] font-mono-num text-muted hover:text-ink hover:border-ink/40 transition cursor-pointer max-w-full"
            >
              <span className="uppercase text-[10px] tracking-wider shrink-0">
                ID
              </span>
              <span className="text-ink font-medium truncate min-w-0">
                {studentId}
              </span>
              {copiedId ? (
                <Check
                  size={12}
                  strokeWidth={2.2}
                  className="text-safe shrink-0"
                />
              ) : (
                <Copy size={12} strokeWidth={2} className="shrink-0" />
              )}
            </button>
          </div>
        </div>

        {/* 2 Pestañas claras orientadas al docente */}
        <div
          className="px-5 border-b border-line flex items-center gap-2 overflow-x-auto overflow-y-hidden bg-surface shrink-0"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'resumen'}
            onClick={() => setActiveTab('resumen')}
            className={`inline-flex items-center gap-1.5 py-3 px-3 text-xs border-b-2 cursor-pointer whitespace-nowrap transition ${
              activeTab === 'resumen'
                ? 'font-bold border-ink text-ink'
                : 'font-medium border-transparent text-muted hover:text-ink'
            }`}
          >
            <ClipboardList size={14} strokeWidth={2} />
            <span>Resumen del estudiante</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'mensajes'}
            onClick={() => setActiveTab('mensajes')}
            className={`inline-flex items-center gap-1.5 py-3 px-3 text-xs border-b-2 cursor-pointer whitespace-nowrap transition ${
              activeTab === 'mensajes'
                ? 'font-bold border-ink text-ink'
                : 'font-medium border-transparent text-muted hover:text-ink'
            }`}
          >
            <MessageSquare size={14} strokeWidth={2} />
            <span>
              Mensajes y evolución (
              <span className="font-mono-num">
                {detailedStudent
                  ? timeline.length
                  : (behavioral?.total_posts ?? 0)}
              </span>
              )
            </span>
          </button>
        </div>

        {/* Contenido */}
        <div
          ref={contentRef}
          className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1 min-h-0"
        >
          {!student && isLoading && (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-muted">
              <Loader2 size={20} className="animate-spin text-ink" />
              <span>Cargando expediente del estudiante…</span>
            </div>
          )}

          {!student && error && (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-xs">
              <div className="inline-flex items-center gap-2 text-risk font-medium">
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={refetch}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line text-ink hover:border-ink transition cursor-pointer"
              >
                <RefreshCw size={13} />
                <span>Reintentar</span>
              </button>
            </div>
          )}

          {/* ============================================================= */}
          {/* PESTAÑA 1: RESUMEN DEL ESTUDIANTE                             */}
          {/* ============================================================= */}
          {student &&
            behavioral &&
            affective &&
            cognitive &&
            statusInfo &&
            activeTab === 'resumen' && (
              <div className="space-y-5">
                {/* 1. Tres indicadores clave alineados */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  {/* Card 1: Nivel de malestar (unificado con la tabla) */}
                  <div className="p-4 rounded-xl border border-line bg-surface flex flex-col justify-between gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-ink">
                        Nivel de malestar
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${statusInfo.badgeClass}`}
                      >
                        {statusInfo.label}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between gap-2 font-mono-num">
                        <span
                          className={`text-2xl font-bold leading-none ${statusInfo.textClass}`}
                        >
                          {formatPercent(affective.avg_distress_pct)}
                        </span>
                        {avgDistress !== undefined && (
                          <span className="text-[11px] text-muted">
                            Grupo: {formatPercent(avgDistress)}
                          </span>
                        )}
                      </div>

                      <div className="relative w-full h-2 rounded-full bg-line">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${statusInfo.dotClass}`}
                          style={{
                            width: `${Math.min(100, Math.max(0, affective.avg_distress_pct))}%`,
                          }}
                        />
                        {avgDistress !== undefined && (
                          <div
                            className="absolute top-1/2 -translate-y-1/2 w-0.5 h-3.5 bg-ink/50 rounded-full"
                            style={{
                              left: `${Math.min(100, Math.max(0, avgDistress))}%`,
                            }}
                            title={`Promedio del grupo: ${formatPercent(avgDistress)}`}
                          />
                        )}
                      </div>
                    </div>

                    <p className="text-[11px] text-muted truncate">
                      Emoción habitual:{' '}
                      <strong className="text-ink">{emotionLabel}</strong>
                    </p>
                  </div>

                  {/* Card 2: Participación */}
                  <div className="p-4 rounded-xl border border-line bg-surface flex flex-col justify-between gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-ink">
                        Participación
                      </span>
                      <span className="px-2 py-0.5 rounded-md border border-line text-[11px] font-semibold text-ink">
                        {getParticipationLevelLabel(
                          behavioral.engagement_score_pct,
                        )}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between gap-2 font-mono-num">
                        <span className="text-2xl font-bold text-ink leading-none">
                          {formatPercent(behavioral.engagement_score_pct)}
                        </span>
                        {avgEngagement !== undefined && (
                          <span className="text-[11px] text-muted">
                            Grupo: {formatPercent(avgEngagement)}
                          </span>
                        )}
                      </div>

                      <div className="relative w-full h-2 rounded-full bg-line">
                        <div
                          className="h-full bg-ink rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.min(100, Math.max(0, behavioral.engagement_score_pct))}%`,
                          }}
                        />
                        {avgEngagement !== undefined && (
                          <div
                            className="absolute top-1/2 -translate-y-1/2 w-0.5 h-3.5 bg-ink/50 rounded-full"
                            style={{
                              left: `${Math.min(100, Math.max(0, avgEngagement))}%`,
                            }}
                            title={`Promedio del grupo: ${formatPercent(avgEngagement)}`}
                          />
                        )}
                      </div>
                    </div>

                    <p className="text-[11px] text-muted truncate">
                      {behavioral.total_posts === 1 ? (
                        '1 mensaje registrado'
                      ) : (
                        <>
                          <span className="font-mono-num font-medium text-ink">
                            {formatNumber(behavioral.total_posts)}
                          </span>{' '}
                          mensajes ·{' '}
                          <span className="font-mono-num font-medium text-ink">
                            {behavioral.unique_active_days}
                          </span>{' '}
                          {behavioral.unique_active_days === 1
                            ? 'día activo'
                            : 'días activos'}
                        </>
                      )}
                    </p>
                  </div>

                  {/* Card 3: Calidad de aportes */}
                  <div className="p-4 rounded-xl border border-line bg-surface flex flex-col justify-between gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-ink">
                        Calidad de aportes
                      </span>
                      <span className="px-2 py-0.5 rounded-md border border-line text-[11px] font-semibold text-ink">
                        {getCognitiveLevelLabel(
                          cognitive.cognitive_mastery_pct,
                        )}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between gap-2 font-mono-num">
                        <span className="text-2xl font-bold text-ink leading-none">
                          {formatPercent(cognitive.cognitive_mastery_pct)}
                        </span>
                        {avgCognitive !== undefined && (
                          <span className="text-[11px] text-muted">
                            Grupo: {formatPercent(avgCognitive)}
                          </span>
                        )}
                      </div>

                      <div className="relative w-full h-2 rounded-full bg-line">
                        <div
                          className="h-full bg-ink rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.min(100, Math.max(0, cognitive.cognitive_mastery_pct))}%`,
                          }}
                        />
                        {avgCognitive !== undefined && (
                          <div
                            className="absolute top-1/2 -translate-y-1/2 w-0.5 h-3.5 bg-ink/50 rounded-full"
                            style={{
                              left: `${Math.min(100, Math.max(0, avgCognitive))}%`,
                            }}
                            title={`Promedio del grupo: ${formatPercent(avgCognitive)}`}
                          />
                        )}
                      </div>
                    </div>

                    <p
                      className="text-[11px] text-muted truncate"
                      title={getIntentTeacherDescription(
                        cognitive.primary_intent,
                      )}
                    >
                      {getIntentTeacherDescription(cognitive.primary_intent)}
                    </p>
                  </div>
                </div>

                {/* 3. Mensaje destacado visible desde la primera pantalla */}
                <div className="p-4 rounded-xl border border-line bg-surface space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold text-ink">
                        {highlightedPost
                          ? highlightedPost.reasonLabel
                          : 'Último mensaje del estudiante'}
                      </h3>
                      <p className="text-[11px] text-muted">
                        Contexto real de lo que escribió el estudiante en el
                        foro
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (highlightedPost) {
                          setSelectedPostIdx(highlightedPost.index)
                        }
                        setActiveTab('mensajes')
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-ink hover:underline cursor-pointer"
                    >
                      <span>
                        {timeline.length > 1
                          ? `Ver todos (${timeline.length})`
                          : 'Ver detalle del mensaje'}
                      </span>
                      <ArrowRight size={13} strokeWidth={2} />
                    </button>
                  </div>

                  {isLoading && !detailedStudent ? (
                    <div className="py-4 flex items-center gap-2 text-xs text-muted">
                      <Loader2 size={14} className="animate-spin text-ink" />
                      <span>Cargando mensaje del estudiante…</span>
                    </div>
                  ) : error && !detailedStudent ? (
                    <div className="py-2 flex items-center justify-between gap-2 text-xs text-risk">
                      <span>No se pudo cargar el mensaje: {error}</span>
                      <button
                        type="button"
                        onClick={refetch}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-risk-border text-risk cursor-pointer"
                      >
                        <RefreshCw size={12} />
                        <span>Reintentar</span>
                      </button>
                    </div>
                  ) : highlightedPost ? (
                    <ForumPostCard
                      post={highlightedPost.post}
                      variant="embedded"
                    />
                  ) : null}
                </div>

                {/* 4. Comparativa con su grupo y datos de actividad */}
                <div className="rounded-xl border border-line bg-surface overflow-hidden">
                  <h3 className="px-4 py-3 text-xs font-bold text-ink border-b border-line">
                    Comparativa con su grupo y datos de actividad
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-line">
                    {/* Izquierda: Diferencia frente al grupo */}
                    <div className="md:col-span-5 p-4 flex flex-col justify-between gap-4">
                      <div>
                        <div className="text-xs font-bold text-ink">
                          Diferencia frente al grupo
                        </div>
                        <p className="text-[11px] text-muted mt-0.5">
                          Puntos porcentuales por encima o debajo del promedio
                          del curso
                        </p>
                      </div>

                      <div className="space-y-4 my-auto">
                        {[
                          {
                            key: 'distress',
                            label: 'Malestar',
                            studentScore: affective.avg_distress_pct,
                            groupScore: avgDistress,
                            lowerIsBetter: true,
                          },
                          {
                            key: 'engagement',
                            label: 'Participación',
                            studentScore: behavioral.engagement_score_pct,
                            groupScore: avgEngagement,
                            lowerIsBetter: false,
                          },
                          {
                            key: 'cognitive',
                            label: 'Enfoque',
                            studentScore: cognitive.cognitive_mastery_pct,
                            groupScore: avgCognitive,
                            lowerIsBetter: false,
                          },
                        ].map((item) => {
                          const hasGroup = item.groupScore !== undefined
                          const rawDelta = hasGroup
                            ? item.studentScore - item.groupScore!
                            : 0
                          const delta = Number(rawDelta.toFixed(1))
                          const isNeutral = Math.abs(delta) < 0.05
                          const isFavorable = item.lowerIsBetter
                            ? delta < 0
                            : delta > 0
                          const halfWidth = Math.max(
                            2,
                            Math.min(50, Math.abs(delta) / 2),
                          )

                          const deltaTextClass = isNeutral
                            ? 'text-muted'
                            : isFavorable
                              ? 'text-safe'
                              : item.lowerIsBetter
                                ? 'text-risk'
                                : 'text-caution'

                          const barColorClass = isNeutral
                            ? 'bg-muted'
                            : isFavorable
                              ? 'bg-safe'
                              : item.lowerIsBetter
                                ? 'bg-risk'
                                : 'bg-caution'

                          const deltaLabel = !hasGroup
                            ? 'Sin ref.'
                            : isNeutral
                              ? 'Igual al grupo'
                              : `${delta > 0 ? '+' : ''}${delta.toFixed(1)} pts`

                          return (
                            <div key={item.key} className="space-y-1.5">
                              <div className="flex items-baseline justify-between gap-2 text-xs">
                                <span className="font-semibold text-ink">
                                  {item.label}
                                </span>
                                <span
                                  className={`font-mono-num text-[11px] font-semibold ${deltaTextClass}`}
                                >
                                  {deltaLabel}
                                </span>
                              </div>

                              <div
                                className="relative w-full h-2 rounded-full bg-line"
                                title={
                                  hasGroup
                                    ? `${item.label}: alumno ${formatPercent(item.studentScore)} vs. grupo ${formatPercent(item.groupScore!)} (${deltaLabel})`
                                    : `${item.label}: ${formatPercent(item.studentScore)}`
                                }
                              >
                                {hasGroup && !isNeutral && (
                                  <div
                                    className={`absolute top-0 bottom-0 transition-all duration-300 ${
                                      delta > 0
                                        ? 'rounded-r-full'
                                        : 'rounded-l-full'
                                    } ${barColorClass}`}
                                    style={
                                      delta > 0
                                        ? {
                                            left: '50%',
                                            width: `${halfWidth}%`,
                                          }
                                        : {
                                            right: '50%',
                                            width: `${halfWidth}%`,
                                          }
                                    }
                                  />
                                )}
                                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-0.5 h-3.5 rounded-full bg-ink/60 z-10 pointer-events-none" />
                              </div>

                              <div className="flex items-center justify-between text-[10px] text-muted font-mono-num">
                                <span>
                                  Alumno: {formatPercent(item.studentScore)}
                                </span>
                                {hasGroup && (
                                  <span>
                                    Grupo: {formatPercent(item.groupScore!)}
                                  </span>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>

                      <div className="pt-2.5 border-t border-line flex items-center justify-between gap-2 text-[10px] text-muted">
                        <span>← Menor al promedio</span>
                        <span className="text-right">Mayor al promedio →</span>
                      </div>
                    </div>

                    {/* Derecha: Datos de actividad */}
                    <div className="md:col-span-7 flex flex-col divide-y divide-line text-xs">
                      <div className="flex-1 px-4 py-3.5 flex items-center justify-between gap-4">
                        <div>
                          <div className="font-semibold text-ink">
                            Pico más alto de malestar
                          </div>
                          <div className="text-[11px] text-muted mt-0.5">
                            Nivel máximo detectado en un mensaje
                          </div>
                        </div>
                        <span
                          className={`font-mono-num text-sm font-bold shrink-0 ${getStatusInfo(affective.max_distress_pct).textClass}`}
                        >
                          {formatPercent(affective.max_distress_pct)}
                        </span>
                      </div>

                      <div className="flex-1 px-4 py-3.5 flex items-center justify-between gap-4">
                        <div>
                          <div className="font-semibold text-ink">
                            Tipo de aporte principal
                          </div>
                          <div className="text-[11px] text-muted mt-0.5">
                            Lo que más hace al escribir en el foro
                          </div>
                        </div>
                        <span className="font-semibold text-ink text-right shrink-0">
                          {getIntentLabel(cognitive.primary_intent)}
                        </span>
                      </div>

                      <div className="flex-1 px-4 py-3.5 flex items-center justify-between gap-4">
                        <div>
                          <div className="font-semibold text-ink">
                            Constancia en el foro
                          </div>
                          <div className="text-[11px] text-muted mt-0.5">
                            {behavioral.active_span_days > 0
                              ? `En un periodo de ${behavioral.active_span_days} días`
                              : 'Participación en un mismo día'}
                          </div>
                        </div>
                        <span className="font-mono-num font-semibold text-ink shrink-0">
                          {behavioral.unique_active_days}{' '}
                          {behavioral.unique_active_days === 1
                            ? 'día activo'
                            : 'días activos'}
                        </span>
                      </div>

                      <div className="flex-1 px-4 py-3.5 flex items-center justify-between gap-4">
                        <div>
                          <div className="font-semibold text-ink">
                            Extensión de sus mensajes
                          </div>
                          <div className="text-[11px] text-muted mt-0.5">
                            Promedio de{' '}
                            <span className="font-mono-num font-medium text-ink">
                              {Math.round(behavioral.avg_word_count)}
                            </span>{' '}
                            palabras por mensaje
                          </div>
                        </div>
                        <span className="font-mono-num font-semibold text-ink shrink-0">
                          {formatNumber(behavioral.total_words)} palabras
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

          {/* ============================================================= */}
          {/* PESTAÑA 2: MENSAJES Y EVOLUCIÓN (SIN DUPLICACIÓN)             */}
          {/* ============================================================= */}
          {student && activeTab === 'mensajes' && (
            <div className="space-y-5">
              {isLoading && !detailedStudent ? (
                <div className="border border-line rounded-xl p-10 flex items-center justify-center gap-2 text-xs text-muted">
                  <Loader2 size={16} className="animate-spin text-ink" />
                  <span>Cargando mensajes y evolución…</span>
                </div>
              ) : error && !detailedStudent ? (
                <div className="border border-risk-border bg-risk-soft rounded-xl p-4 flex items-center justify-between gap-3 text-xs text-risk">
                  <span>Error al cargar los mensajes: {error}</span>
                  <button
                    type="button"
                    onClick={refetch}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-risk-border bg-surface text-risk font-medium cursor-pointer"
                  >
                    <RefreshCw size={12} />
                    <span>Reintentar</span>
                  </button>
                </div>
              ) : (
                <>
                  {/* Gráfica de evolución SOLO cuando hay 2+ mensajes */}
                  {hasMultiplePosts ? (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-ink">
                              Evolución emocional a lo largo del curso
                            </h3>
                            {trendSummary && (
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${trendSummary.badgeClass}`}
                              >
                                {trendSummary.label}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted mt-0.5">
                            {trendSummary
                              ? `${trendSummary.detail} Haz clic en un punto para resaltarlo en la lista.`
                              : 'Haz clic en un punto para resaltarlo en la lista.'}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-risk" />
                            <span>Prioritario</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-caution" />
                            <span>Atención</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-safe" />
                            <span>Estable</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-risk font-medium">
                            <span className="w-3.5 border-b border-dashed border-risk inline-block" />
                            <span>Umbral 30%</span>
                          </span>
                        </div>
                      </div>

                      <div className="border border-line rounded-xl px-2.5 sm:px-4 py-3 bg-surface">
                        <TimelineChart
                          timeline={timeline}
                          selectedIndex={safePostIdx}
                          onSelectIndex={handleSelectChartPoint}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-xl border border-line bg-row-hover flex items-start gap-2.5 text-xs text-muted">
                      <Info size={15} className="text-ink shrink-0 mt-0.5" />
                      <span>
                        Este estudiante cuenta con{' '}
                        <strong className="text-ink">
                          1 sola participación registrada
                        </strong>
                        . La gráfica de evolución aparecerá automáticamente
                        cuando tenga 2 o más mensajes en el foro.
                      </span>
                    </div>
                  )}

                  {/* Lista única de mensajes sincronizada con la gráfica */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                        Publicaciones del estudiante en el foro (
                        <span className="font-mono-num">{timeline.length}</span>)
                      </h3>

                      {hasMultiplePosts && (
                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-muted select-none whitespace-nowrap">
                            Filtrar por estado:
                          </span>
                          <FilterSelect
                            ariaLabel="Filtrar mensajes por estado"
                            value={postStatusFilter}
                            options={POST_STATUS_OPTIONS}
                            onChange={setPostStatusFilter}
                            align="right"
                            className="w-[160px]"
                          />
                        </div>
                      )}
                    </div>

                    {filteredPosts.length === 0 ? (
                      <div className="p-6 text-center text-xs text-muted border border-line rounded-xl">
                        No hay mensajes de este estudiante en este estado.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {filteredPosts.map((post) => (
                          <ForumPostCard
                            key={`${post.created_at}-${post.originalIndex}`}
                            post={post}
                            messageNumber={post.originalIndex + 1}
                            interactive={hasMultiplePosts}
                            isSelected={
                              hasMultiplePosts &&
                              post.originalIndex === safePostIdx
                            }
                            onClick={() => {
                              if (hasMultiplePosts) {
                                setSelectedPostIdx(post.originalIndex)
                              }
                            }}
                            cardRef={(node) => {
                              postCardRefs.current[post.originalIndex] = node
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Pie del Modal */}
        <div className="px-4 sm:px-5 py-3 border-t border-line flex items-center justify-between gap-2 bg-surface text-xs shrink-0">
          <button
            type="button"
            disabled={currentIndex <= 0}
            onClick={onNavigatePrev}
            aria-label="Expediente anterior"
            className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg border border-line text-ink hover:border-ink transition cursor-pointer whitespace-nowrap disabled:opacity-35 disabled:cursor-not-allowed"
          >
            <ChevronLeft size={14} strokeWidth={2} className="shrink-0" />
            <span>Anterior</span>
          </button>

          <span className="font-mono-num text-muted whitespace-nowrap">
            {currentIndex >= 0 ? (
              <>
                <strong className="text-ink font-semibold">
                  {currentIndex + 1}
                </strong>{' '}
                de {totalInPage}
              </>
            ) : (
              ''
            )}
          </span>

          <button
            type="button"
            disabled={currentIndex < 0 || currentIndex >= totalInPage - 1}
            onClick={onNavigateNext}
            aria-label="Siguiente expediente"
            className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg border border-line text-ink hover:border-ink transition cursor-pointer whitespace-nowrap disabled:opacity-35 disabled:cursor-not-allowed"
          >
            <span>Siguiente</span>
            <ChevronRight size={14} strokeWidth={2} className="shrink-0" />
          </button>
        </div>
      </div>
    </div>
  )
}
