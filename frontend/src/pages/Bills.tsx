import { useQuery } from '@tanstack/react-query'
import { CalendarCheck, CreditCard, Repeat } from '@phosphor-icons/react'
import { api, type Bill } from '../api'
import { Badge, Card, cx, Empty, List, PageSkeleton, Section, IconBadge } from '../components/ui'
import { money, shortDate } from '../format'
import { useMoneyMutation } from '../hooks'

export const whenLabel = (b: Bill) =>
  b.overdue ? `${-b.daysLeft} day${b.daysLeft === -1 ? '' : 's'} late` : b.daysLeft === 0 ? 'Today' : b.daysLeft === 1 ? 'Tomorrow' : `In ${b.daysLeft} days`

/** Bills the app has learned from repeating payments, plus card due dates. Nothing to set up. Part of Repeating. */
export function BillsPart() {
  const q = useQuery({ queryKey: ['bills'], queryFn: () => api<Bill[]>('/bills') })
  const ignore = useMoneyMutation((key: string) => api('/bills/ignore', { body: { key } }))
  const soon = (q.data ?? []).filter((b) => b.daysLeft <= 14)
  const later = (q.data ?? []).filter((b) => b.daysLeft > 14)
  const total = soon.reduce((s, b) => s + b.amount, 0)

  return (
    <>
        {!q.data ? (
          <PageSkeleton />
        ) : q.data.length === 0 ? (
          <Empty icon={Repeat} title="No bills yet">
            Regular payments appear here with their next due date.
          </Empty>
        ) : (
          <>
            <Card>
              <p className="ink-2 text-small">Due within 14 days</p>
              <p className="display mt-0.5 text-heading">{money(total)}</p>
              <p className="ink-2 mt-0.5 text-small">
                {soon.length} bill{soon.length === 1 ? '' : 's'}
              </p>
            </Card>
            {soon.length > 0 && (
              <Section title="Coming up">
                <BillList bills={soon} onIgnore={(k) => ignore.mutate(k)} />
              </Section>
            )}
            {later.length > 0 && (
              <Section title="Later bills">
                <BillList bills={later} onIgnore={(k) => ignore.mutate(k)} />
              </Section>
            )}
            <details className="ink-2 mt-2 px-1 text-small">
              <summary className="link cursor-pointer py-3">How bills are detected</summary>
              Similar payments at regular intervals become bills. Choose “Not a bill” to stop tracking one.
            </details>
          </>
        )}
    </>
  )
}

export function BillList({ bills, onIgnore }: { bills: Bill[]; onIgnore?: (key: string) => void }) {
  return (
    <List>
      {bills.map((b) => (
        <div key={b.key} className="flex items-center gap-3 px-4 py-3">
          <IconBadge icon={b.card ? CreditCard : CalendarCheck} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-body font-medium">{b.name}</span>
            <span className="ink-2 block truncate text-small">
              {shortDate(b.due)} · {b.every}
              {b.account && !b.card ? ` · ${b.account}` : ''}
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="tabular block text-body font-semibold">
              {b.amountVaries ? '~' : ''}
              {money(b.amount)}
            </span>
            <span className="mt-0.5 flex items-center justify-end gap-2">
              <Badge tone={b.overdue ? 'negative' : b.daysLeft <= 3 ? 'attention' : 'neutral'}>{whenLabel(b)}</Badge>
              {onIgnore && !b.card && (
                <button className={cx('link tap ink-3 text-caption')} onClick={() => onIgnore(b.key)}>
                  Not a bill
                </button>
              )}
            </span>
          </span>
        </div>
      ))}
    </List>
  )
}
