import { DetailPanel } from '../components/DetailPanel'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CalendarCheck, CreditCard, Repeat } from '@phosphor-icons/react'
import { api, type Bill } from '../api'
import { Badge, Card, Button, QueryError, ErrorText, Empty, List, PageSkeleton, Section, IconBadge } from '../components/ui'
import { money, shortDate } from '../format'
import { useMoneyMutation } from '../hooks'

export const whenLabel = (b: Bill) =>
  b.overdue ? `${-b.daysLeft} day${b.daysLeft === -1 ? '' : 's'} late` : b.daysLeft === 0 ? 'Today' : b.daysLeft === 1 ? 'Tomorrow' : `In ${b.daysLeft} days`

/** Bills the app has learned from repeating payments, plus card due dates. Nothing to set up. Part of Repeating. */
export function BillsPart() {
  const q = useQuery({ queryKey: ['bills'], queryFn: () => api<Bill[]>('/bills') })
  const [selected, setSelected] = useState<Bill | null>(null)
  const [hidden, setHidden] = useState<Bill | null>(null)
  const ignore = useMoneyMutation(
    (bill: Bill) => api('/bills/ignore', { body: { key: bill.key } }),
    (_, bill) => {
      setHidden(bill)
      setSelected(null)
    },
  )
  const undo = useMoneyMutation(
    (key: string) => api('/bills/unignore', { body: { key } }),
    () => setHidden(null),
  )
  const soon = (q.data ?? []).filter((b) => b.daysLeft <= 14)
  const later = (q.data ?? []).filter((b) => b.daysLeft > 14)
  const total = soon.reduce((s, b) => s + b.amount, 0)

  return (
    <>
      <div className="group grid grid-cols-1 gap-x-6 xl:has-[[data-detail]]:grid-cols-2">
        <div className="min-w-0">
          {hidden && (
            <Card className="mb-3 flex items-center justify-between gap-2">
              {hidden.name} hidden
              <Button size="sm" disabled={undo.isPending} onClick={() => undo.mutate(hidden.key)}>
                Undo
              </Button>
            </Card>
          )}
          <ErrorText error={undo.error} />
          {q.error ? (
            <QueryError error={q.error} retry={() => q.refetch()} />
          ) : !q.data ? (
            <PageSkeleton />
          ) : q.data.length === 0 ? (
            <Empty icon={Repeat} title="No bills yet">
              Regular payments appear here with their next due date.
            </Empty>
          ) : (
            <>
              <Card>
                <p className="ink-2 text-small">Due or overdue within 14 days</p>
                <p className="display mt-0.5 text-heading">
                  {soon.some((bill) => !bill.card || bill.amountVaries) && '≈'}
                  {money(total)}
                </p>
                <p className="ink-2 mt-0.5 text-small">
                  {soon.length} bill{soon.length === 1 ? '' : 's'}
                </p>
              </Card>
              <div className="grid grid-cols-1 gap-x-4 lg:grid-cols-2 group-has-[[data-detail]]:grid-cols-1">
                {[
                  { title: 'Overdue', bills: soon.filter((bill) => bill.overdue) },
                  { title: 'Today and tomorrow', bills: soon.filter((bill) => !bill.overdue && bill.daysLeft <= 1) },
                  { title: 'Next 14 days', bills: soon.filter((bill) => bill.daysLeft > 1) },
                  { title: 'Later', bills: later },
                ].map(
                  (group) =>
                    group.bills.length > 0 && (
                      <Section key={group.title} title={group.title}>
                        <BillList bills={group.bills} onSelect={setSelected} />
                      </Section>
                    ),
                )}
              </div>
              <details className="ink-2 mt-2 px-1 text-small">
                <summary className="link cursor-pointer py-3">How bills are detected</summary>
                Similar payments at regular intervals become bills. Choose “Not a bill” to stop tracking one.
              </details>
            </>
          )}
        </div>
        <DetailPanel half open={!!selected} title={selected?.name ?? 'Bill'} onClose={() => setSelected(null)}>
          {selected && (
            <div className="space-y-3">
              <p className="text-heading font-semibold">{money(selected.amount)}</p>
              <p>
                {selected.card ? 'Card due' : 'Estimated'} · {shortDate(selected.due)} · {selected.every}
              </p>
              {selected.account && <p>{selected.account}</p>}
              {selected.lastPaid && <p>Last paid {shortDate(selected.lastPaid)}</p>}
              {!selected.card && (
                <Button className="w-full" variant="secondary" disabled={ignore.isPending} onClick={() => ignore.mutate(selected)}>
                  Not a bill
                </Button>
              )}
              <ErrorText error={ignore.error} />
            </div>
          )}
        </DetailPanel>
      </div>
    </>
  )
}

function BillList({ bills, onSelect }: { bills: Bill[]; onSelect: (bill: Bill) => void }) {
  return (
    <List>
      {bills.map((b) => (
        <button key={b.key} onClick={() => onSelect(b)} className="row flex w-full items-center gap-3 px-4 py-3 text-left">
          <IconBadge icon={b.card ? CreditCard : CalendarCheck} />
          <span className="min-w-0 flex-1">
            <span className="block break-words text-body font-medium">{b.name}</span>
            <span className="ink-2 block break-words text-small">
              {shortDate(b.due)} · {b.every}
              {b.account && !b.card ? ` · ${b.account}` : ''}
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="tabular block text-body font-semibold">
              {!b.card || b.amountVaries ? '≈' : ''}
              {money(b.amount)}
            </span>
            <span className="mt-0.5 flex items-center justify-end gap-2">
              <Badge tone={b.overdue ? 'negative' : b.daysLeft <= 3 ? 'attention' : 'neutral'}>{whenLabel(b)}</Badge>
            </span>
          </span>
        </button>
      ))}
    </List>
  )
}
