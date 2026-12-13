import { useQuery } from '@tanstack/react-query'
import { CaretLeft, CaretRight, Receipt, X } from '@phosphor-icons/react'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, qs, type Page as Paged, type Report, type Txn } from '../api'
import { CategoryList, DailyBars, PeriodBars, SpendCalendar } from '../components/charts'
import TxnRow from '../components/TxnRow'
import TxnSheet from '../components/TxnSheet'
import {
  Card,
  BigMoney,
  QueryError,
  Delta,
  Empty,
  List,
  Page,
  PageHeader,
  Section,
  Segmented,
  Skeleton,
  Sheet,
  TextButton,
  IconButton,
  MORE,
} from '../components/ui'
import { money, shortDate, ymd, zonedInstant } from '../format'
import { useExpansion } from '../hooks'
import { BASE } from '../motion'

import { activityLink, addDays, asDate, endOf, periodBounds, shift, startOf, type View } from '../period'

const today = () => ymd()
const instant = (d: string) => zonedInstant(d).toISOString()
const short = (d: string, o: Intl.DateTimeFormatOptions) => asDate(d).toLocaleDateString('en-IN', { timeZone: 'UTC', ...o })
const dayTitle = (d: string) =>
  d === today() ? 'Today' : d === addDays(today(), -1) ? 'Yesterday' : short(d, { weekday: 'short', day: 'numeric', month: 'short' })
function periodLabel(v: View, start: string) {
  if (v === 'day') return dayTitle(start)
  if (v === 'month') return short(start, { month: 'long', year: 'numeric' })
  const end = addDays(start, 6)
  const sameMonth = start.slice(0, 7) === end.slice(0, 7)
  return `${short(start, sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'short' })} – ${short(end, { day: 'numeric', month: 'short' })}`
}
const report = (from: string, to: string) => api<Report>('/reports' + qs({ from: instant(from), to: instant(to) }))

/**
 * Insights for a day, a week or a month. Tapping a date in the calendar or the week chart switches the whole
 * page to that day (totals, its transactions, where the money went); tapping it again returns to the period.
 */
export default function Reports() {
  const [params, setParams] = useSearchParams()
  const view = (params.get('view') as View) || 'month'
  const anchor = params.get('at') ?? (params.get('month') ? params.get('month') + '-01' : today())
  const start = startOf(view, anchor)
  const end = endOf(view, start)
  const selected = view === 'day' ? null : params.get('day')
  const [placesOpen, setPlacesOpen] = useExpansion('places')
  const [incomeOpen, setIncomeOpen] = useExpansion('income')
  const [dailyOpen, setDailyOpen] = useExpansion('daily')
  const nav = useNavigate()
  const [open, setOpen] = useState<Txn | null>(null)

  const set = (next: { view?: View; at?: string; day?: string | null }) => {
    const p = new URLSearchParams()
    p.set('view', next.view ?? view)
    p.set('at', next.at ?? start)
    const d = next.day === undefined ? selected : next.day
    if (d && (next.view ?? view) !== 'day') p.set('day', d)
    setParams(p, { replace: true })
    window.scrollTo(0, 0)
  }

  const { until, previous: prevStart, previousEnd, comparable } = periodBounds(view, start, today())
  const period = useQuery({ queryKey: ['reports', view, start, until], queryFn: () => report(start, until) })
  const previous = useQuery({
    queryKey: ['reports', view, prevStart, previousEnd],
    queryFn: () => report(prevStart, previousEnd),
    enabled: comparable && !selected,
  })
  const months = useQuery({
    queryKey: ['reports-monthly', start.slice(0, 7)],
    queryFn: () => api<{ month: string; expense: number; income: number }[]>('/reports/monthly' + qs({ until: start.slice(0, 7), months: 6 })),
    enabled: view === 'month',
  })

  // What the details below are about: the chosen day, or the whole period.
  const focusDay = view === 'day' ? start : selected
  const dayReport = useQuery({
    queryKey: ['reports', 'day', focusDay, focusDay && addDays(focusDay, 1)],
    queryFn: () => report(focusDay!, addDays(focusDay!, 1)),
    enabled: !!focusDay && view !== 'day',
  })
  const dayTxns = useQuery({
    queryKey: ['transactions', 'day-preview', focusDay],
    queryFn: () => api<Paged<Txn>>('/transactions' + qs({ from: instant(focusDay!), to: instant(addDays(focusDay!, 1)), size: 6 })),
    enabled: !!focusDay,
  })
  const focus = view === 'day' ? period.data : focusDay ? dayReport.data : period.data
  const activity = (direction: 'DEBIT' | 'CREDIT', category?: number | null, merchant?: string) =>
    activityLink(focusDay ?? start, focusDay ? addDays(focusDay, 1) : until, direction, category, merchant)
  const canNext = end <= today()

  return (
    <Page>
      <PageHeader
        back={MORE}
        title="Insights"
        action={
          <Link className="link tap text-label text-accent" to="/review">
            Year in review
          </Link>
        }
      />

      <Segmented<View>
        value={view}
        onChange={(v) => set({ view: v, at: v === view ? start : (selected ?? (start <= today() && today() < end ? today() : start)), day: null })}
        options={[
          { value: 'day', label: 'Day' },
          { value: 'week', label: 'Week' },
          { value: 'month', label: 'Month' },
        ]}
      />

      <div className="mt-3 flex items-center justify-between">
        <IconButton icon={CaretLeft} label="Previous" onClick={() => set({ at: shift(view, start, -1), day: null })} />
        <span className="text-body font-semibold">{periodLabel(view, start)}</span>
        <IconButton icon={CaretRight} label="Next" disabled={!canNext} onClick={() => set({ at: shift(view, start, 1), day: null })} />
      </div>

      {/* The chosen day, with one tap back to the whole period */}
      <AnimatePresence initial={false}>
        {selected && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={BASE}
            className="overflow-hidden"
          >
            <button
              onClick={() => set({ day: null })}
              className="pressable mt-3 flex w-full items-center justify-between rounded-box bg-ink px-4 py-3 text-left text-surface"
            >
              <span className="text-body">
                Showing <b>{dayTitle(selected)}</b>
              </span>
              <span className="flex items-center gap-1 text-small opacity-80">
                Back to {view === 'week' ? 'the week' : 'the month'} <X size={14} weight="bold" />
              </span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <QueryError error={selected ? dayReport.error : period.error} retry={() => (selected ? dayReport.refetch() : period.refetch())} />
      {focus ? (
        <Card className="mt-3">
          <Link className="link block" to={activity('DEBIT')}>
            <span className="ink-2 text-small">
              Spent <CaretRight className="inline" size={12} />
            </span>
            <BigMoney value={focus.expense} className="block text-display-sm" />
          </Link>
          {!selected && comparable && previous.data && previous.data.expense > 0 && (
            <div className="ink-2 flex flex-wrap items-center gap-2 text-small">
              <Delta now={focus.expense} before={previous.data.expense} goodWhenUp={false} />
              <span>
                vs {shortDate(prevStart)}
                {previousEnd !== addDays(prevStart, 1) && ' – ' + shortDate(addDays(previousEnd, -1))} · {money(previous.data.expense)}
              </span>
            </div>
          )}
          <div className="mt-3 flex flex-wrap justify-between gap-3 border-t border-line pt-3 tabular">
            <button className="link text-left" onClick={() => setIncomeOpen(true)} aria-haspopup="dialog">
              <span className="ink-2 block text-small">
                Received <CaretRight className="inline" size={12} />
              </span>
              <strong className="text-positive">{money(focus.income)}</strong>
            </button>
            <Sheet view title="Income breakdown" open={incomeOpen} onClose={() => setIncomeOpen(false)}>
              <Link className="link mb-4 block py-3 font-semibold text-accent" to={activity('CREDIT')}>
                All received transactions
              </Link>
              <CategoryList
                items={focus.incomeByCategory}
                kind="income"
                limit={focus.incomeByCategory.length}
                onSelect={(category) => nav(activity('CREDIT', category.categoryId ?? null))}
              />
            </Sheet>
            <div>
              <p className="ink-2 text-small">{focusDay || focus.income < focus.expense ? 'Net' : 'Saved'}</p>
              <strong className={focus.income < focus.expense ? 'text-negative' : ''}>{money(focus.income - focus.expense)}</strong>
            </div>
          </div>
        </Card>
      ) : (
        !(selected ? dayReport.error : period.error) && <Skeleton className="mt-4 h-40 rounded-card" />
      )}

      {focus && !focus.expense && !focus.income && <Empty icon={Receipt} title="No spending or income" />}
      <div className="grid grid-cols-1 gap-x-5 lg:has-[>section+section]:grid-cols-2">
        {focus && focus.expenseByCategory.length > 0 && (
          <Section title="Spending by category">
            <Card className="p-3">
              <CategoryList
                items={focus.expenseByCategory}
                kind="expense"
                limit={5}
                onSelect={(category) => nav(activity('DEBIT', category.categoryId ?? null))}
              />
            </Card>
          </Section>
        )}
        {view === 'month' && !selected && months.data && (
          <Section title="Last 6 months">
            <Card className="p-4">
              <PeriodBars
                highlightLast
                selected={null}
                onSelect={(m) => m && set({ at: m + '-01', day: null })}
                items={months.data.map((m) => ({ key: m.month, label: short(m.month + '-01', { month: 'short' }), value: m.expense }))}
              />
            </Card>
          </Section>
        )}
      </div>
      {focusDay && (
        <Section
          title="Transactions"
          action={
            <Link className="link text-accent" to={'/transactions' + qs({ from: focusDay, to: focusDay })}>
              See all
            </Link>
          }
        >
          <QueryError error={dayTxns.error} retry={() => dayTxns.refetch()} />
          {dayTxns.isLoading && <Skeleton className="h-32 rounded-card" />}
          {dayTxns.data &&
            (dayTxns.data.items.length ? (
              <List>
                {dayTxns.data.items.map((txn) => (
                  <TxnRow key={txn.id} t={txn} onClick={() => setOpen(txn)} />
                ))}
              </List>
            ) : (
              <Empty icon={Receipt} title="No transactions" />
            ))}
        </Section>
      )}
      {view !== 'day' && (
        <Section title="Daily spending" action={view === 'month' && period.data && <TextButton onClick={() => setDailyOpen(true)}>Calendar</TextButton>}>
          {view === 'month' && period.data && (
            <Card className="p-4">
              <DailyBars name="Spent" data={period.data.daily.map((day) => ({ label: short(day.day, { day: 'numeric' }), value: day.expense }))} />
              <Sheet view half title="Daily spending" open={dailyOpen} onClose={() => setDailyOpen(false)}>
                <SpendCalendar month={start.slice(0, 7)} daily={period.data.daily} selected={selected} onSelect={(d) => set({ day: d })} />
              </Sheet>
            </Card>
          )}
          {view === 'week' && period.data && (
            <Card className="p-4">
              <PeriodBars
                selected={selected}
                onSelect={(d) => set({ day: d })}
                items={Array.from({ length: 7 }, (_, i) => {
                  const d = addDays(start, i)
                  return {
                    key: d,
                    label: short(d, { weekday: 'narrow' }),
                    sub: short(d, { day: 'numeric' }),
                    value: period.data!.daily.find((x) => x.day === d)?.expense ?? 0,
                    disabled: d > today(),
                  }
                })}
              />
              <p className="ink-2 mt-3 text-caption">
                {selected && dayReport.data ? `${dayTitle(selected)}: ${money(dayReport.data!.expense)} spent` : 'Tap a day to see its transactions'}
              </p>
            </Card>
          )}
        </Section>
      )}
      {focus && focus.topMerchants.length > 0 && (
        <Section title="Top places" action={focus.topMerchants.length > 3 && <TextButton onClick={() => setPlacesOpen(true)}>See all</TextButton>}>
          <TopList items={focus.topMerchants.slice(0, 3)} link={(name) => activity('DEBIT', undefined, name)} />
          <Sheet view title="Top places" open={placesOpen} onClose={() => setPlacesOpen(false)}>
            <TopList items={focus.topMerchants} link={(name) => activity('DEBIT', undefined, name)} />
          </Sheet>
        </Section>
      )}
      <TxnSheet txn={open} onClose={() => setOpen(null)} />
    </Page>
  )
}

function TopList({ items, link }: { link: (name: string) => string; items: { name: string; total: number; count: number }[] }) {
  const max = Math.max(1, ...items.map((i) => i.total))
  return (
    <List>
      {items.map((m) => (
        <Link to={link(m.name)} key={m.name} className="row block px-4 py-3">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate text-body">{m.name}</span>
            <span className="tabular shrink-0 text-body font-semibold">{money(m.total)}</span>
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="h-1 flex-1 overflow-hidden rounded-full bg-surface-2">
              <span className="block h-full rounded-full bg-[var(--bar)]" style={{ width: `${(m.total / max) * 100}%` }} />
            </span>
            <span className="ink-3 w-8 text-right text-micro">×{m.count}</span>
          </div>
        </Link>
      ))}
    </List>
  )
}
