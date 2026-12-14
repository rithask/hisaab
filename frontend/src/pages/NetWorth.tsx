import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { api, type NetWorthPoint } from '../api'
import { NetWorthChart } from '../components/NetWorthChart'
import { DetailAction, BigMoney, Card, Delta, Page, PageHeader, PageSkeleton, QueryError, Section, Segmented, Skeleton } from '../components/ui'
import { money0, shortDate } from '../format'

type Range = '1m' | '3m' | '6m' | '1y' | 'all'

/** Net worth over time, from daily snapshots (earlier days rebuilt from transactions). */
export default function NetWorth() {
  const [params, setParams] = useSearchParams()
  const range = (params.get('range') || '3m') as Range
  const setRange = (range: Range) => setParams({ range }, { replace: true })
  const q = useQuery({
    queryKey: ['networth', range],
    queryFn: ({ signal }) => api<NetWorthPoint[]>('/networth?range=' + range, { signal }),
    // Today's balance is common to every range. Hide the previous period's figures while switching.
    placeholderData: keepPreviousData,
  })
  const pts = q.data ?? []
  const first = pts[0], last = pts[pts.length - 1]
  const estimated = pts.filter((p) => p.estimated)

  return (
    <>
      <Page>
        <PageHeader up={{ to: '/', label: 'Home' }} title="Net worth" />
        {q.error ? <QueryError error={q.error} retry={() => q.refetch()} /> : !q.data ? (
          <PageSkeleton />
        ) : !last ? (
          <Card className="p-5 text-body">The first snapshot is taken shortly after the app starts. Check back in a minute.</Card>
        ) : (
          <>
            <p className="ink-2 text-body">Today</p>
            <BigMoney value={last.netWorth} className="block text-display-sm leading-tight" />
            {q.isPlaceholderData ? <Skeleton className="mt-1 h-5 w-48" /> : first && first !== last && (
              <p className="mt-1 flex items-center gap-2 text-label">
                <Delta now={last.netWorth} before={first.netWorth} />
                <span className="ink-2">
                  {last.netWorth >= first.netWorth ? '+' : '−'}
                  {money0(Math.abs(last.netWorth - first.netWorth))} since {shortDate(first.day)}
                </span>
              </p>
            )}
            <Segmented<Range>
              className="mt-5"
              value={range}
              onChange={setRange}
              options={[
                { value: '1m', label: '1M' },
                { value: '3m', label: '3M' },
                { value: '6m', label: '6M' },
                { value: '1y', label: '1Y' },
                { value: 'all', label: 'All' },
              ]}
            />
            <Card className="mt-3 p-3">
              {q.isPlaceholderData ? (
                <Skeleton className="h-[220px]" />
              ) : (
                <NetWorthChart key={range} points={pts} height={220} animate={q.isFetchedAfterMount} />
              )}
            </Card>
            {!q.isPlaceholderData && estimated.length > 0 && (
              <DetailAction title="Dashed line · Estimated values" info>
                Missing balances use recorded transactions and the earliest available investment value.
              </DetailAction>
            )}
            <Section title="Made up of">
              <Card className="grid grid-cols-2 gap-3">
                <Part label="Cash & bank" value={last.cash} />
                <Part label="Investments" value={last.investments} />
                <Part label="Owed to you" value={last.receivable} />
                <Part label="You owe people" value={-last.payable} />
                <Part label="Card dues" value={-last.cardDues} />
              </Card>
            </Section>
          </>
        )}
      </Page>
    </>
  )
}

function Part({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="ink-2 text-small">{label}</p>
      <p className={'tabular mt-0.5 text-title font-semibold' + (value < 0 ? ' text-negative' : '')}>
        {value < 0 ? '−' : ''}
        {money0(Math.abs(value))}
      </p>
    </div>
  )
}
