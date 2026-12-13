import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, type YearReview } from '../api'
import { CategoryList, PeriodBars } from '../components/charts'
import { BigMoney, Card, Chip, Delta, List, Page, PageHeader, PageSkeleton, QueryError, Section } from '../components/ui'
import { addDays, activityLink } from '../period'
import { ymd, formatDay, money, money0, shortDate } from '../format'

const monthName = (m: string) => formatDay(m + '-01', { month: 'long' })

/** The year at a glance. */
export default function Review() {
  const [params, setParams] = useSearchParams()
  const year = Number(params.get('year') ?? ymd().slice(0, 4))
  const nav = useNavigate()
  const q = useQuery({ queryKey: ['review', year], queryFn: () => api<YearReview>('/review?year=' + year) })
  const r = q.data

  return (
    <>
      <Page>
        <PageHeader up={{ to: '/reports', label: 'Insights' }} title={`${year} in review`} subtitle={r?.partial ? 'So far this year' : undefined} />
        {r && r.years.length > 1 && (
          <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
            {r.years.map((y) => (
              <Chip key={y} active={y === year} onClick={() => setParams({ year: String(y) }, { replace: true })}>
                {y}
              </Chip>
            ))}
          </div>
        )}
        {q.error ? (
          <QueryError error={q.error} retry={() => q.refetch()} />
        ) : !r ? (
          <PageSkeleton />
        ) : (
          <>
            <Card className="p-5">
              <p className="ink-2 text-label">{r.saved < 0 ? 'Net' : 'You saved'}</p>
              <BigMoney value={r.saved} paise={false} className="block text-display-sm leading-tight" />
              {r.savingsRate != null && <p className="ink-2 mt-1 text-label">{r.savingsRate}% of what came in</p>}
              <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-line pt-3 tabular">
                <div>
                  <p className="ink-2 text-small">Received</p>
                  <strong className="text-positive">{money0(r.income)}</strong>
                </div>
                <div>
                  <p className="ink-2 text-small">Spent</p>
                  <strong>{money0(r.expense)}</strong>
                </div>
              </div>
            </Card>

            <Section title="Daily averages and activity">
              <div className="grid grid-cols-2 gap-2">
                <Fact label="Transactions" value={String(r.transactions)} />
                <Fact label="Spent per day" value={money0(r.perDay)} />
                <Fact label="No-spend days" value={String(r.noSpendDays)} />
                <Fact label="Busiest day" value={r.busiestWeekday ?? '—'} />
              </div>
            </Section>
            {r.months.length > 0 && (
              <Section title="Month by month">
                <Card className="px-2 py-4 min-[360px]:px-4">
                  <PeriodBars
                    selected={null}
                    onSelect={(m) => m && nav(`/reports?view=month&at=${m}-01`)}
                    items={r.months.map((m) => ({ key: m.month, label: monthName(m.month).slice(0, 3), value: m.expense }))}
                  />
                  <p className="ink-2 mt-3 text-small">
                    {r.bestMonth && (
                      <>
                        Best month: <b>{monthName(r.bestMonth)}</b>.{' '}
                      </>
                    )}
                    {r.costliestMonth && (
                      <>
                        Costliest: <b>{monthName(r.costliestMonth)}</b>.{' '}
                      </>
                    )}
                  </p>
                </Card>
              </Section>
            )}

            {r.categories.length > 0 && (
              <Section title="Spending by category">
                <Card className="p-3">
                  <CategoryList
                    items={r.categories}
                    kind="expense"
                    limit={6}
                    onSelect={(c) => nav(activityLink(`${year}-01-01`, r.partial ? addDays(ymd(), 1) : `${year + 1}-01-01`, 'DEBIT', c.categoryId ?? null))}
                  />
                </Card>
              </Section>
            )}

            {(r.biggest || r.mostVisited || r.merchants.length > 0 || (r.networthStart != null && r.networthEnd != null)) && (
              <Section title="Highlights">
                <List>
                  {r.biggest && (
                    <Line label="Biggest expense" value={`${r.biggest.payee ?? '—'} · ${money(r.biggest.amount)}`} sub={shortDate(r.biggest.day)} />
                  )}
                  {r.mostVisited && <Line label="Most frequent" value={r.mostVisited} sub={`${r.mostVisitedCount} times`} />}
                  {r.merchants[0] && <Line label="Spent most at" value={r.merchants[0].name} sub={money0(r.merchants[0].total)} />}
                  {r.networthStart != null && r.networthEnd != null && (
                    <Line
                      label="Net worth"
                      value={`${money0(r.networthStart)} → ${money0(r.networthEnd)}`}
                      sub={<Delta now={r.networthEnd} before={r.networthStart} />}
                    />
                  )}
                </List>
              </Section>
            )}

            {(r.lastYearExpense > 0 || r.lastYearIncome > 0) && (
              <Section title={`Compared with ${year - 1}${r.partial ? ' through ' + shortDate(ymd()) : ''}`}>
                <Card className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="ink-2 text-small">Spent</p>
                    <p className="tabular text-title font-semibold">{money0(r.expense)}</p>
                    <Delta now={r.expense} before={r.lastYearExpense} goodWhenUp={false} />
                  </div>
                  <div>
                    <p className="ink-2 text-small">Received</p>
                    <p className="tabular text-title font-semibold">{money0(r.income)}</p>
                    <Delta now={r.income} before={r.lastYearIncome} />
                  </div>
                </Card>
              </Section>
            )}
          </>
        )}
      </Page>
    </>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="surface rounded-box px-3 py-2.5">
      <p className="ink-2 text-caption">{label}</p>
      <p className="tabular mt-0.5 break-words text-title font-semibold">{value}</p>
    </div>
  )
}

function Line({ label, value, sub }: { label: string; value: string; sub?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3">
      <span className="ink-2 text-small">{label}</span>
      <span className="basis-full wrap-anywhere text-body font-medium">{value}</span>
      {sub && <span className="ink-3 shrink-0 text-caption">{sub}</span>}
    </div>
  )
}
