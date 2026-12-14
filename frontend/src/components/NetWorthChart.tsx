import { useEffect, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { compact, formatDay, money0 } from '../format'

/**
 * SVG presentation attributes (fill/stroke) can't use CSS variables, so resolve the theme tokens to real
 * colours and re-resolve when the light/dark scheme changes.
 */
function useChartColors() {
  const read = () => {
    const cs = getComputedStyle(document.documentElement)
    const v = (n: string) => cs.getPropertyValue(n).trim()
    return { grid: v('--c-grid'), axis: v('--c-axis'), ink: v('--ink'), surface: v('--surface') }
  }
  const [c, setC] = useState(read)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const on = () => setC(read())
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return c
}

/**
 * Net worth over time: one series, so no legend. Real snapshots are a solid line; days rebuilt from transactions
 * (investments estimated) are dashed. Hover/tap shows the day's breakdown.
 */
export function NetWorthChart({
  points,
  height = 200,
  animate = true,
}: {
  points: { day: string; netWorth: number; cash: number; cardDues: number; investments: number; estimated: boolean }[]
  height?: number
  animate?: boolean
}) {
  const c = useChartColors()
  // Two overlapping series so the estimated stretch can be dashed; the boundary point belongs to both.
  const lastEstimated = points.reduce((idx, p, i) => (p.estimated ? i : idx), -1)
  const data = points.map((p, i) => ({
    ...p,
    real: i >= lastEstimated ? p.netWorth : null,
    est: i <= lastEstimated + 1 && lastEstimated >= 0 ? p.netWorth : null,
  }))
  const label = (d: string) => formatDay(d, { day: 'numeric', month: 'short' })
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
        <defs>
          <linearGradient id="nwFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={c.ink} stopOpacity={0.12} />
            <stop offset="100%" stopColor={c.ink} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={c.grid} />
        <XAxis dataKey="day" tickFormatter={label} tickLine={false} axisLine={false} tick={{ fill: c.axis, fontSize: 11 }} minTickGap={40} />
        <YAxis tickFormatter={compact} tickLine={false} axisLine={false} tick={{ fill: c.axis, fontSize: 11 }} width={56} domain={['auto', 'auto']} />
        <Tooltip
          isAnimationActive={false}
          cursor={{ stroke: c.axis, strokeWidth: 1 }}
          content={({ active, payload }) => {
            const p = active && payload?.[0]?.payload
            if (!p) return null
            return (
              <div className="glass rounded-box px-3 py-2 text-caption shadow-[var(--shadow-float)]">
                <p className="font-semibold">{formatDay(p.day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</p>
                <p className="tabular mt-1 text-label font-semibold">{money0(p.netWorth)}</p>
                <p className="ink-2 tabular">
                  Cash {money0(p.cash)} · Cards −{money0(p.cardDues)} · Investments {money0(p.investments)}
                </p>
                {p.estimated && <p className="ink-3 mt-1">Investments estimated for this day</p>}
              </div>
            )
          }}
        />
        <Area
          type="monotone"
          dataKey="est"
          stroke={c.ink}
          strokeOpacity={0.45}
          strokeWidth={2}
          strokeDasharray="4 4"
          fill="url(#nwFill)"
          connectNulls={false}
          dot={false}
          activeDot={{ r: 4, strokeWidth: 2, stroke: c.surface }}
          isAnimationActive={false}
        />
        <Area
          type="monotone"
          dataKey="real"
          stroke={c.ink}
          strokeWidth={2}
          fill="url(#nwFill)"
          connectNulls={false}
          dot={false}
          activeDot={{ r: 4, strokeWidth: 2, stroke: c.surface }}
          isAnimationActive={animate ? 'auto' : false}
          animationDuration={220}
          animationEasing="ease-out"
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}
