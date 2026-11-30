import type { RadarMetric } from '../../types/student'
import { formatNumber, formatPercent } from '../../utils/formatters'
import { getStatusInfo } from '../../utils/status'

interface MultidimensionalProfileCardProps {
  totalPosts: number
  radarAvg: RadarMetric[]
}

interface DimensionBar {
  key: string
  label: string
  hint: string
  score: number
  barClass: string
  valueClass: string
}

function getDimensionScore(radar: RadarMetric[], dimension: string): number {
  return radar.find((metric) => metric.dimension === dimension)?.score ?? 0
}

export function MultidimensionalProfileCard({
  totalPosts,
  radarAvg,
}: MultidimensionalProfileCardProps) {
  const distressScore = getDimensionScore(radarAvg, 'Distress Risk')
  const engagementScore = getDimensionScore(radarAvg, 'Behavioral Engagement')
  const cognitiveScore = getDimensionScore(radarAvg, 'Cognitive Depth')
  const distressStatus = getStatusInfo(distressScore)

  const dimensions: DimensionBar[] = [
    {
      key: 'distress',
      label: 'Malestar',
      hint: 'Promedio afectivo (menor es mejor)',
      score: distressScore,
      barClass: distressStatus.dotClass,
      valueClass: distressStatus.textClass,
    },
    {
      key: 'engagement',
      label: 'Participación',
      hint: 'Actividad, extensión y constancia',
      score: engagementScore,
      barClass: 'bg-ink',
      valueClass: 'text-ink',
    },
    {
      key: 'cognitive',
      label: 'Enfoque',
      hint: 'Profundidad cognitiva de los aportes',
      score: cognitiveScore,
      barClass: 'bg-ink',
      valueClass: 'text-ink',
    },
  ]

  return (
    <div className="border border-line rounded-xl bg-surface p-4 flex flex-col justify-between gap-3 min-h-[255px]">
      {/* Encabezado */}
      <div>
        <h3 className="text-sm font-bold text-ink leading-snug">
          Perfil multidimensional
        </h3>
        <div className="mt-0.5 flex items-baseline gap-1.5">
          <span className="font-mono-num text-xs font-semibold text-ink">
            {formatNumber(totalPosts)}
          </span>
          <span className="text-[11px] text-muted">mensajes analizados</span>
        </div>
      </div>

      {/* 3 barras horizontales (0–100%) */}
      <div className="space-y-3 my-auto text-xs">
        {radarAvg.length === 0 ? (
          <p className="text-muted text-center py-6">Sin datos disponibles</p>
        ) : (
          dimensions.map((item) => {
            const clampedScore = Math.min(100, Math.max(0, item.score))
            return (
              <div
                key={item.key}
                className="space-y-1"
                title={`${item.label}: ${formatPercent(item.score)} · ${item.hint}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink font-medium">{item.label}</span>
                  <span
                    className={`font-mono-num text-[11px] font-semibold shrink-0 ${item.valueClass}`}
                  >
                    {formatPercent(item.score)}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-line overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${item.barClass}`}
                    style={{ width: `${clampedScore}%` }}
                  />
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* Pie informativo */}
      <div className="pt-2.5 border-t border-line/70 text-[11px] text-muted truncate">
        Promedio del curso (0–100%)
      </div>
    </div>
  )
}
