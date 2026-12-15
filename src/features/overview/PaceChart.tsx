import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Line } from 'react-chartjs-2'
import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  type Plugin,
} from 'chart.js'
import { daysInMonth, fromISO, type ISODate } from '@/lib/finance/dates'
import { plannedAtDay, type Pace } from '@/lib/finance/pace'
import { formatINR, type Paise } from '@/lib/finance/money'
import { useTheme } from '@/lib/useTheme'
import { motionOff } from '@/lib/motion'

ChartJS.register(CategoryScale, LinearScale, LineElement, PointElement, Tooltip, Filler)

const NARROW = '(max-width: 767px)'
function useNarrow() {
  return useSyncExternalStore(
    (cb) => {
      const mq = matchMedia(NARROW)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => matchMedia(NARROW).matches,
    () => false,
  )
}

/** ₹33k, ₹28.7k: short enough for a phone. */
function shortINR(p: Paise): string {
  const k = p / 100 / 1000
  return `₹${k >= 100 ? Math.round(k) : Math.round(k * 10) / 10}k`
}

const css = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim()
const compact = (p: Paise) => (p === 0 ? '0' : `${Math.round(p / 100000)}k`)

type Progress = { current: number }

/** Draws the lines left to right on first load by clipping the plot area to a growing width. */
const makeReveal = (progress: Progress): Plugin<'line'> => ({
  id: 'reveal',
  beforeDatasetsDraw(chart) {
    const p = progress.current
    if (p >= 1) return
    const { ctx, chartArea, width, height } = chart
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, chartArea.left + (width - chartArea.left) * p, height)
    ctx.clip()
  },
  afterDatasetsDraw(chart) {
    if (progress.current < 1) chart.ctx.restore()
  },
})

/** Direct labels at the ends of the lines, so the chart does not rely on colour or a legend alone. */
const makeEndLabels = (compact: boolean, progress: Progress): Plugin<'line'> => ({
  id: 'endLabels',
  afterDatasetsDraw(chart) {
    if (progress.current < 1) return
    const { ctx, chartArea } = chart
    const ink = css('--ink')
    const ink2 = css('--ink-2')
    const proj = chart.getDatasetMeta(2)
    const plan = chart.getDatasetMeta(1)
    const pEnd = proj.data[proj.data.length - 1]
    const lEnd = plan.data[plan.data.length - 1]
    const projVal = chart.data.datasets[2].data[proj.data.length - 1] as number
    const planVal = chart.data.datasets[1].data[plan.data.length - 1] as number
    if (!pEnd || !lEnd) return
    ctx.save()
    ctx.textBaseline = 'middle'
    const x = chartArea.right + 8
    // Each label is two lines: a name, then the amount. Keep both blocks inside the canvas and apart.
    const BLOCK = 30
    const GAP = 6
    const topLimit = 8
    const bottomLimit = chart.height - 8 - BLOCK
    const blocks = [
      { y: pEnd.y - BLOCK / 2, name: 'Projected', bold: true, color: ink, value: projVal },
      { y: lEnd.y - BLOCK / 2, name: 'Budget', bold: false, color: ink2, value: planVal },
    ].sort((p1, p2) => p1.y - p2.y)
    blocks[0].y = Math.max(topLimit, blocks[0].y)
    blocks[1].y = Math.max(blocks[1].y, blocks[0].y + BLOCK + GAP)
    if (blocks[1].y > bottomLimit) {
      blocks[1].y = bottomLimit
      blocks[0].y = Math.max(topLimit, Math.min(blocks[0].y, bottomLimit - BLOCK - GAP))
    }
    for (const b of blocks) {
      ctx.fillStyle = b.color
      ctx.font = `${b.bold ? '600 ' : ''}12px "Geist Variable", system-ui, sans-serif`
      ctx.fillText(b.name, x, b.y + 7)
      ctx.font = '12px "Geist Variable", system-ui, sans-serif'
      ctx.fillText(
        compact ? shortINR(b.value) : formatINR(Math.round(b.value / 100) * 100),
        x,
        b.y + 7 + 14,
      )
    }
    ctx.restore()
  },
})

export function PaceChart({
  today,
  pace,
  plannedTotalPaise,
  upfrontPaise,
}: {
  today: ISODate
  pace: Pace
  plannedTotalPaise: Paise
  upfrontPaise: Paise
}) {
  useTheme() // re-render when the theme changes, so the canvas picks up the new colours
  const themeNow = document.documentElement.dataset.theme
  const narrow = useNarrow()
  const total = daysInMonth(today)
  const monthShort = new Intl.DateTimeFormat('en-IN', { month: 'short' }).format(fromISO(today))
  const dayNow = pace.actual.length
  const chartRef = useRef<ChartJS<'line'> | null>(null)
  const [progress] = useState<Progress>(() => ({ current: motionOff() ? 1 : 0 }))

  // Run the left-to-right reveal once, when the chart first appears.
  useEffect(() => {
    const chart = chartRef.current
    if (!chart || motionOff()) return
    const start = performance.now()
    let raf = 0
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 1000)
      progress.current = 1 - Math.pow(1 - p, 3)
      chartRef.current?.draw()
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [progress])

  const data = useMemo(() => {
    const labels = Array.from({ length: total }, (_, i) => String(i + 1))
    const actualColor = css('--line-actual')
    const projColor = css('--line-proj')
    const planned = labels.map((_, i) =>
      plannedAtDay(i + 1, total, plannedTotalPaise, upfrontPaise),
    )
    const actual = labels.map((_, i) => (i < dayNow ? pace.actual[i] : null))
    const projected = labels.map((_, i) =>
      i === dayNow - 1 ? pace.actualToDatePaise : i === total - 1 ? pace.projectedEndPaise : null,
    )
    return {
      labels,
      datasets: [
        {
          label: 'Actual',
          data: actual,
          borderColor: actualColor,
          borderWidth: 2.5,
          pointRadius: 0,
          tension: 0,
          spanGaps: false,
          pointHoverRadius: 5,
        },
        {
          label: 'Planned pace',
          data: planned,
          borderColor: css('--pace'),
          borderWidth: 2,
          borderDash: [5, 4],
          pointRadius: 0,
        },
        {
          label: 'Projected',
          data: projected,
          borderColor: projColor,
          borderWidth: 2,
          borderDash: [2, 4],
          pointRadius: 0,
          spanGaps: true,
        },
      ],
    }
  }, [pace, plannedTotalPaise, upfrontPaise, total, dayNow, themeNow])

  const todayMarker: Plugin<'line'> = {
    id: 'todayMarker',
    afterDatasetsDraw(chart) {
      if (progress.current < 1) return
      const { ctx, chartArea, scales } = chart
      const x = scales.x.getPixelForValue(dayNow - 1)
      const y = scales.y.getPixelForValue(pace.actualToDatePaise)
      ctx.save()
      ctx.strokeStyle = css('--axis')
      ctx.setLineDash([2, 3])
      ctx.beginPath()
      ctx.moveTo(x, chartArea.top)
      ctx.lineTo(x, chartArea.bottom)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = css('--ink-2')
      ctx.font = '12px "Geist Variable", system-ui, sans-serif'
      ctx.textAlign = 'right'
      ctx.fillText('Today', x - 6, chartArea.top + 10)
      ctx.fillStyle = css('--line-actual')
      ctx.strokeStyle = css('--surface')
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(x, y, 5.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    },
  }

  const yMax = Math.max(plannedTotalPaise, pace.projectedEndPaise, pace.actualToDatePaise, 100000)
  const niceMax = Math.ceil(yMax / 1000000) * 1000000

  return (
    <div className="h-[260px]">
      <Line
        ref={chartRef}
        role="img"
        aria-label={`Spending so far ${formatINR(pace.actualToDatePaise)}, planned ${formatINR(plannedTotalPaise)}, on course to end at ${formatINR(pace.projectedEndPaise)}.`}
        data={data}
        plugins={[makeReveal(progress), makeEndLabels(narrow, progress), todayMarker]}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          layout: { padding: { right: narrow ? 74 : 112 } },
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                title: (items) => `Day ${items[0].label}`,
                label: (c) => `${c.dataset.label}: ${formatINR(Math.round(c.parsed.y ?? 0))}`,
              },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              border: { color: css('--axis') },
              ticks: {
                color: css('--ink-2'),
                font: { size: 12 },
                maxRotation: 0,
                autoSkip: false,
                callback: (_v, i) =>
                  i === 0
                    ? `${monthShort} 1`
                    : [8, 15, 22, total].includes(i + 1)
                      ? String(i + 1)
                      : '',
              },
            },
            y: {
              min: 0,
              max: niceMax,
              grid: { color: css('--grid') },
              border: { display: false },
              ticks: {
                color: css('--ink-2'),
                font: { size: 12 },
                maxTicksLimit: 5,
                callback: (v) => compact(Number(v)),
              },
            },
          },
        }}
      />
    </div>
  )
}
