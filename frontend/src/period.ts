import { qs } from './api'
import { ymd } from './format'

export type View = 'day' | 'week' | 'month'

// ---- dates (calendar dates in the app's time zone, as yyyy-MM-dd strings) ----------------------------------------------------------

export const asDate = (d: string) => new Date(d + 'T00:00:00Z')
const fmt = (d: Date) => d.toISOString().slice(0, 10)
export const addDays = (d: string, n: number) => fmt(new Date(asDate(d).getTime() + n * 864e5))
export const startOf = (v: View, d: string) => {
  if (v === 'day') return d
  if (v === 'week') return addDays(d, -((asDate(d).getUTCDay() + 6) % 7)) // Monday
  return d.slice(0, 8) + '01'
}
export const endOf = (v: View, start: string) => {
  if (v === 'day') return addDays(start, 1)
  if (v === 'week') return addDays(start, 7)
  const x = asDate(start)
  return fmt(new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 1)))
}
export const shift = (v: View, start: string, n: number) => {
  if (v === 'day') return addDays(start, n)
  if (v === 'week') return addDays(start, 7 * n)
  const x = asDate(start)
  return fmt(new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + n, 1)))
}

/** Reports use exclusive ends. Don't compare a partial month with a shorter month lacking the same day. */
export function periodBounds(view: View, start: string, today: string) {
  const end = endOf(view, start)
  const partial = start <= today && addDays(today, 1) < end
  const until = partial ? addDays(today, 1) : end
  const previous = shift(view, start, -1)
  const elapsed = (asDate(until).getTime() - asDate(start).getTime()) / 864e5
  const previousEnd = partial ? addDays(previous, elapsed) : start
  return { until, previous, previousEnd, comparable: previousEnd <= start }
}

/** Activity's date picker uses inclusive dates. */
export function activityLink(from: string, until: string, direction: 'DEBIT' | 'CREDIT', categoryId?: number | null, merchant?: string) {
  return '/transactions' + qs({
    from, to: addDays(until, -1), direction, personal: true, categoryId, merchant,
    uncategorized: categoryId === null ? true : undefined,
  })
}

/** Inclusive presets for both the quick date picker and the full Activity filter form. */
export function activityRanges(today = ymd()) {
  const month = startOf('month', today)
  const year = Number(today.slice(0, 4))
  const financialYear = today.slice(5, 7) < '04' ? year - 1 : year
  return [
    { label: 'This month', from: month, to: today },
    { label: 'Last month', from: shift('month', month, -1), to: addDays(month, -1) },
    { label: 'Last 3 months', from: shift('month', month, -2), to: today },
    { label: 'This financial year', from: `${financialYear}-04-01`, to: today },
  ]
}
