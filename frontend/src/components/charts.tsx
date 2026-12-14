import { useMemo, useState } from 'react'
import type { CategoryTotal } from '../api'
import { useExpansion } from '../hooks'
import { categoryIcon } from '../icons'
import { compact, formatDay, money, money0, ymd } from '../format'
import { cx, IconBadge, TextButton } from './ui'

/**
 * Ranked categories. Bar length carries magnitude in one hue; the category's own colour is only used
 * for its icon tile (identity), never to encode value.
 */
export function CategoryList({
  items,
  kind,
  limit = 5,
  onSelect,
}: {
  items: CategoryTotal[]
  kind: 'expense' | 'income'
  limit?: number
  onSelect?: (c: CategoryTotal) => void
}) {
  const [expanded, setExpanded] = useExpansion(kind + 'Categories')
  if (items.length === 0) return <p className="ink-3 py-6 text-center text-label">Nothing here yet.</p>
  const rows = expanded ? items : items.slice(0, limit)
  const max = Math.max(1, ...items.map((item) => item.total))
  const sum = items.reduce((s, x) => s + x.total, 0)
  return (
    <div className="space-y-1">
      {rows.map((r) => {
        const Icon = categoryIcon(r.categoryId ? r : null)
        return (
          <button
            key={r.name}
            className="row flex w-full items-center gap-3 rounded-box p-1.5 text-left"
            title={`${r.name}: ${money(r.total)} · ${r.count} transaction${r.count === 1 ? '' : 's'}`}
            onClick={() => onSelect?.(r)}
          >
            <IconBadge icon={Icon} color={r.color} />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate text-body font-medium">{r.name}</span>
                <span className="tabular shrink-0 text-body font-semibold">{money0(r.total)}</span>
              </span>
              <span className="mt-1.5 flex items-center gap-2">
                <span className="h-1 flex-1 overflow-hidden rounded-full bg-line-strong">
                  <span
                    className="block h-full origin-left rounded-full transition-transform duration-base ease-standard motion-reduce:transition-none"
                    style={{ transform: `scaleX(${r.total / max})`, background: kind === 'expense' ? 'var(--bar)' : 'var(--positive)' }}
                  />
                </span>
                <span className="tabular ink-3 w-8 text-right text-micro font-medium">{sum ? Math.round((r.total / sum) * 100) : 0}%</span>
              </span>
            </span>
          </button>
        )
      })}
      {rows.length < items.length && (
        <TextButton className="min-h-11 w-full" onClick={() => setExpanded(true)}>
          See all categories
        </TextButton>
      )}
    </div>
  )
}

/**
 * Calendar heatmap of daily spending for one month (sequential single-hue ramp).
 * Pass `selected`/`onSelect` to let the page react to the chosen day; otherwise it just shows the day's total.
 */
export function SpendCalendar({
  month,
  daily,
  selected,
  onSelect,
}: {
  month: string
  daily: { day: string; expense: number }[]
  selected?: string | null
  onSelect?: (day: string | null) => void
}) {
  const [own, setOwn] = useState<string | null>(null)
  const picked = onSelect ? (selected ?? null) : own
  const pick = (d: string | null) => (onSelect ? onSelect(d) : setOwn(d))
  const { cells, thresholds, byDay } = useMemo(() => {
    const [y, m] = month.split('-').map(Number)
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
    const firstDow = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7 // Monday = 0
    const byDay = new Map(daily.map((d) => [d.day, d.expense]))
    const vals = [...byDay.values()].filter((v) => v > 0).sort((a, b) => a - b)
    const q = (p: number) => vals[Math.min(vals.length - 1, Math.floor(p * vals.length))] ?? 0
    const thresholds = [q(0.25), q(0.5), q(0.8)]
    const cells: ({ key: string; d: number } | null)[] = Array.from({ length: firstDow }, () => null)
    for (let d = 1; d <= days; d++) cells.push({ key: `${month}-${String(d).padStart(2, '0')}`, d })
    return { cells, thresholds, byDay }
  }, [month, daily])

  const level = (v: number) => (v <= 0 ? 0 : v <= thresholds[0] ? 1 : v <= thresholds[1] ? 2 : v <= thresholds[2] ? 3 : 4)
  const today = ymd()
  const pickedVal = picked ? (byDay.get(picked) ?? 0) : null

  return (
    <div>
      <div className="ink-3 mb-1.5 grid grid-cols-7 gap-1.5 text-center text-micro font-semibold">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {cells.map((c, i) => {
          if (!c) return <span key={`e${i}`} />
          const v = byDay.get(c.key) ?? 0
          const lv = level(v)
          const future = c.key > today
          return (
            <button
              key={c.key}
              disabled={future}
              aria-pressed={picked === c.key}
              aria-label={`${c.d}: ${money(v)} spent`}
              onClick={() => pick(picked === c.key ? null : c.key)}
              className={cx(
                'pressable relative flex aspect-square items-center justify-center rounded-field text-micro font-semibold transition-[box-shadow,opacity] duration-quick',
                future && 'opacity-35',
                picked && picked !== c.key && 'opacity-45',
                picked === c.key && 'ring-2 ring-ink ring-offset-2 ring-offset-surface',
                c.key === today && picked !== c.key && 'ring-1 ring-ink-3',
              )}
              style={{ background: `var(--heat-${lv})`, color: lv >= 3 ? '#fff' : 'var(--ink-2)' }}
            >
              {c.d}
            </button>
          )
        })}
      </div>
      <div className="mt-3 flex items-center justify-between text-caption">
        <span className="ink-2 min-h-4">
          {picked ? (
            <>
              {formatDay(picked, { weekday: 'short', day: 'numeric', month: 'short' })} · <b className="tabular text-ink">{money(pickedVal!)}</b>
            </>
          ) : onSelect ? (
            'Tap a day to see its transactions'
          ) : (
            'Tap a day'
          )}
        </span>
        <span className="ink-3 flex items-center gap-1">
          Less
          {[0, 1, 2, 3, 4].map((l) => (
            <span key={l} className="h-3 w-3 rounded-[4px]" style={{ background: `var(--heat-${l})` }} />
          ))}
          More
        </span>
      </div>
    </div>
  )
}

/**
 * Tappable spending bars: one per day of a week, or one per month. A single series, so no legend; the value of
 * the chosen bar is written under the chart. Choosing a bar dims the others; choosing it again clears it.
 */
export function PeriodBars({
  items,
  selected,
  onSelect,
  highlightLast,
}: {
  items: { key: string; label: string; sub?: string; value: number; disabled?: boolean }[]
  selected?: string | null
  onSelect: (key: string | null) => void
  highlightLast?: boolean
}) {
  const max = Math.max(1, ...items.map((i) => i.value))
  return (
    <div className={cx('@container flex h-40 items-end sm:gap-2', items.length > 7 ? 'gap-0.5' : 'gap-1')}>
      {items.map((it, idx) => {
        const on = selected === it.key || (!selected && highlightLast && idx === items.length - 1)
        const dim = selected != null && selected !== it.key
        return (
          <button
            key={it.key}
            disabled={it.disabled}
            aria-pressed={selected === it.key}
            title={`${it.label}: ${money(it.value)}`}
            aria-label={`${it.label}${it.sub ? ' ' + it.sub : ''}: ${money(it.value)} spent`}
            onClick={() => onSelect(selected === it.key ? null : it.key)}
            className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5 rounded-lg pressable disabled:opacity-35"
          >
            <span
              className={cx(
                'hidden @[22rem]:block tabular truncate text-micro font-medium transition-opacity duration-quick',
                on ? 'text-ink' : 'ink-3',
                dim && 'opacity-40',
              )}
            >
              {it.value > 0 && (items.length <= 7 || on) ? compact(it.value) : ''}
            </span>
            <span className="flex w-full flex-1 items-end">
              <span
                className={cx(
                  'block h-full w-full origin-bottom rounded-t-[4px] rounded-b-[2px] transition-[transform,opacity] duration-base ease-standard motion-reduce:transition-none',
                  dim ? 'opacity-30 group-hover:opacity-60' : on ? 'opacity-100' : 'opacity-70 group-hover:opacity-100',
                )}
                style={{
                  transform: `scaleY(${Math.max(it.value > 0 ? 0.04 : 0.02, it.value / max)})`,
                  background: it.value > 0 ? 'var(--c-expense)' : 'var(--line-strong)',
                }}
              />
            </span>
            <span
              className={cx(
                'text-micro font-medium',
                items.length > 7 && idx % 2 === 1 && 'invisible @[24rem]:visible',
                selected === it.key ? 'text-ink' : 'ink-2',
              )}
            >
              {it.label}
            </span>
            {it.sub && <span className="ink-3 -mt-1 text-micro">{it.sub}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** Two-part allocation bar (stocks vs funds) with a 2px gap and direct labels. */
export function AllocationBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((s, p) => s + p.value, 0)
  if (total <= 0) return null
  return (
    <div>
      <div className="flex h-3 gap-[2px] overflow-hidden rounded-full">
        {parts
          .filter((p) => p.value > 0)
          .map((p) => (
            <span
              key={p.label}
              title={`${p.label}: ${money0(p.value)}`}
              className="h-full transition-[flex-grow] duration-base"
              style={{ flexGrow: p.value, background: p.color }}
            />
          ))}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-caption">
        {parts.map((p) => (
          <span key={p.label} className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
            <span className="ink-2">{p.label}</span>
            <span className="tabular font-semibold">{Math.round((p.value / total) * 100)}%</span>
          </span>
        ))}
      </div>
    </div>
  )
}
