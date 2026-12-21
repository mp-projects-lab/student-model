import { useEffect, useRef, useState } from 'react'
import type { TimelineEntry } from '../../types/student'
import { formatPercent, formatShortDate } from '../../utils/formatters'
import { getStatusInfo } from '../../utils/status'

interface TimelineChartProps {
  timeline: TimelineEntry[]
  selectedIndex: number
  onSelectIndex: (index: number) => void
}

export function TimelineChart({
  timeline,
  selectedIndex,
  onSelectIndex,
}: TimelineChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [containerWidth, setContainerWidth] = useState(0)

  useEffect(() => {
    const node = containerRef.current
    if (!node) return

    const observer = new ResizeObserver((entries) => {
      const nextWidth = Math.round(entries[0]?.contentRect.width ?? 0)
      if (nextWidth > 0) {
        setContainerWidth(nextWidth)
      }
    })

    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const count = timeline.length
  const measuredWidth = containerWidth > 0 ? containerWidth : 660
  const isCompact = measuredWidth < 480

  const height = isCompact ? 200 : 210
  const padL = isCompact ? 38 : 44
  const padR = isCompact ? 16 : 24
  const padT = 26
  const padB = 30
  const innerX = isCompact ? 18 : 22

  const minPointStep = isCompact
    ? count > 20
      ? 28
      : 44
    : count > 30
      ? 20
      : 32
  const minNeededWidth =
    count > 1 ? padL + padR + innerX * 2 + (count - 1) * minPointStep : 0
  const chartWidth = Math.max(measuredWidth, Math.min(minNeededWidth, 1400))
  const isScrollable = chartWidth > measuredWidth + 4

  const plotW = Math.max(1, chartWidth - padL - padR)
  const plotH = height - padT - padB
  const usableW = Math.max(1, plotW - innerX * 2)

  const getX = (index: number) =>
    count <= 1
      ? padL + plotW / 2
      : padL + innerX + (index / (count - 1)) * usableW

  const getY = (value: number) =>
    padT + plotH - (Math.min(100, Math.max(0, value)) / 100) * plotH

  const y0 = getY(0)
  const y30 = getY(30)
  const y100 = getY(100)

  const useLongLabels =
    !isCompact && count <= 7 && usableW / Math.max(1, count - 1) >= 78
  const minLabelPx = useLongLabels ? 78 : 34
  const maxVisibleLabels = Math.max(2, Math.floor(usableW / minLabelPx) + 1)
  const labelStep =
    count <= maxVisibleLabels
      ? 1
      : Math.ceil((count - 1) / (maxVisibleLabels - 1))

  const coords = timeline.map((entry, index) => ({
    x: getX(index),
    y: getY(entry.distress_pct),
    entry,
    index,
  }))

  const lastX = coords[count - 1]?.x ?? 0

  const polylinePoints =
    count > 1 ? coords.map((pt) => `${pt.x},${pt.y}`).join(' ') : ''

  const areaPath =
    count > 1
      ? `M ${coords[0].x},${y0} ` +
        coords.map((pt) => `L ${pt.x},${pt.y}`).join(' ') +
        ` L ${coords[count - 1].x},${y0} Z`
      : ''

  const selectedPt = coords[selectedIndex]

  return (
    <div ref={containerRef} className="w-full">
      <div className="w-full overflow-x-auto">
        <svg
          width={chartWidth}
          height={height}
          viewBox={`0 0 ${chartWidth} ${height}`}
          className="block select-none"
          role="img"
          aria-label="Evolución de malestar emocional por mensaje"
        >
          <defs>
            <linearGradient
              id="timeline-area-grad"
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop offset="0%" stopColor="#111111" stopOpacity="0.09" />
              <stop offset="100%" stopColor="#111111" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Zona suave de malestar prioritario (>= 30%) */}
          <rect
            x={padL}
            y={y100}
            width={plotW}
            height={y30 - y100}
            fill="#C2452D"
            fillOpacity={0.035}
            rx={4}
          />

          {/* Líneas horizontales de referencia */}
          {[0, 50, 100].map((val) => {
            const y = getY(val)
            return (
              <g key={val}>
                <line
                  x1={padL}
                  y1={y}
                  x2={chartWidth - padR}
                  y2={y}
                  stroke="#E6E6E6"
                  strokeWidth={1}
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#6B6B6B"
                  fontSize={10.5}
                  className="font-mono-num"
                >
                  {val}%
                </text>
              </g>
            )
          })}

          {/* Línea de umbral prioritario (30%) con etiqueta en el eje Y */}
          <line
            x1={padL}
            y1={y30}
            x2={chartWidth - padR}
            y2={y30}
            stroke="#C2452D"
            strokeWidth={1.25}
            strokeDasharray="4 4"
            strokeOpacity={0.8}
          />
          <text
            x={padL - 8}
            y={y30 + 3.5}
            textAnchor="end"
            fill="#C2452D"
            fontSize={10}
            fontWeight={600}
            className="font-mono-num"
          >
            30%
          </text>

          {/* Área suave bajo la curva */}
          {count > 1 && <path d={areaPath} fill="url(#timeline-area-grad)" />}

          {/* Guía vertical del punto seleccionado */}
          {selectedPt && (
            <line
              x1={selectedPt.x}
              y1={selectedPt.y}
              x2={selectedPt.x}
              y2={y0}
              stroke="#111111"
              strokeOpacity={0.18}
              strokeWidth={1}
              strokeDasharray="3 3"
            />
          )}

          {/* Línea principal */}
          {count > 1 && (
            <polyline
              points={polylinePoints}
              fill="none"
              stroke="#111111"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {/* Puntos interactivos y etiquetas X */}
          {coords.map(({ x, y, entry, index }) => {
            const status = getStatusInfo(entry.distress_pct)
            const isSelected = index === selectedIndex
            const isStepped = index % labelStep === 0
            const tooCloseToLast =
              index !== count - 1 && lastX - x < minLabelPx * 0.72
            const showLabel =
              index === 0 ||
              index === count - 1 ||
              (isStepped && !tooCloseToLast)
            const xLabel = useLongLabels
              ? `Mensaje #${index + 1}`
              : `#${index + 1}`

            return (
              <g key={`${entry.created_at}-${index}`}>
                {isSelected && (
                  <>
                    <circle
                      cx={x}
                      cy={y}
                      r={10}
                      fill={status.hex}
                      fillOpacity={0.14}
                    />
                    <circle
                      cx={x}
                      cy={y}
                      r={8.5}
                      fill="none"
                      stroke="#111111"
                      strokeWidth={1.5}
                    />
                  </>
                )}

                <circle
                  cx={x}
                  cy={y}
                  r={count > 40 ? 4.5 : isSelected ? 6 : 5.5}
                  fill={status.hex}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                  className="pointer-events-none"
                />

                {/* Área táctil amplia para facilitar clic/tap en móvil */}
                <circle
                  cx={x}
                  cy={y}
                  r={isCompact ? 16 : 12}
                  fill="transparent"
                  onClick={() => onSelectIndex(index)}
                  className="cursor-pointer"
                >
                  <title>{`Mensaje #${index + 1} (${formatShortDate(entry.created_at)}) · Malestar: ${formatPercent(entry.distress_pct)}`}</title>
                </circle>

                {showLabel && (
                  <text
                    x={x}
                    y={height - 9}
                    textAnchor="middle"
                    fill={isSelected ? '#111111' : '#6B6B6B'}
                    fontSize={10.5}
                    fontWeight={isSelected ? 700 : 400}
                    className="font-mono-num"
                  >
                    {xLabel}
                  </text>
                )}
              </g>
            )
          })}

          {/* Etiqueta flotante limpia del valor seleccionado (sin recortarse en bordes) */}
          {selectedPt && (() => {
            const pillText = formatPercent(selectedPt.entry.distress_pct)
            const pillW = Math.max(46, pillText.length * 7 + 12)
            const pillH = 20
            const showBelow = selectedPt.entry.distress_pct >= 84
            const pillY = showBelow
              ? selectedPt.y + 13
              : selectedPt.y - pillH - 12
            const pillX = Math.max(
              padL + 2,
              Math.min(chartWidth - padR - pillW, selectedPt.x - pillW / 2),
            )

            return (
              <g className="pointer-events-none">
                <rect
                  x={pillX}
                  y={pillY}
                  width={pillW}
                  height={pillH}
                  rx={5}
                  fill="#111111"
                />
                <text
                  x={pillX + pillW / 2}
                  y={pillY + 13.5}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize={10.5}
                  fontWeight={600}
                  className="font-mono-num"
                >
                  {pillText}
                </text>
              </g>
            )
          })()}
        </svg>
      </div>

      {isScrollable && (
        <p className="mt-1.5 text-center text-[10px] text-muted">
          Desliza horizontalmente para ver los {count} mensajes
        </p>
      )}
    </div>
  )
}
