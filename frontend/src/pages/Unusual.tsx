import { useQuery } from '@tanstack/react-query'
import { ArrowCounterClockwise, Copy, CurrencyCircleDollar, Moon, ShieldCheck, Storefront, TrendUp } from '@phosphor-icons/react'
import { useState } from 'react'
import { api, type RefundWatch, type Unusual as Data, type UnusualItem, type UnusualReason } from '../api'
import { TxnSheetById } from '../components/TxnSheet'
import { Badge, Card, Empty, List, Page, PageHeader, PageSkeleton, Section, IconBadge, TextButton } from '../components/ui'
import { count, dateTime, moneyAuto, shortDate, time } from '../format'
import { useMoneyMutation } from '../hooks'

const reasonIcon = { ALLOCATION: ShieldCheck, TRANSFER: ShieldCheck, STATEMENT: ShieldCheck, ADJUSTMENT: Copy, DOUBLE_CHARGE: Copy, BIG_FOR_MERCHANT: TrendUp, NEW_PAYEE_BIG: Storefront, FOREIGN: CurrencyCircleDollar, LATE_NIGHT: Moon } as const

/** Why a payment was flagged, in words. */
export function reasonText(r: UnusualReason, item: UnusualItem): string {
  switch (r.kind) {
    case 'ADJUSTMENT':
      return 'A later import may explain this adjustment. Compare the two before undoing it.'
    case 'ALLOCATION':
      return 'Shares or repayments conflict with this payment. Check the amounts or undo the transfer.'
    case 'TRANSFER':
      return 'The two sides of this transfer disagree. Check both entries before correcting them.'
    case 'STATEMENT':
      return 'This entry differs from its imported statement. Check the account, date and amount.'
    case 'DOUBLE_CHARGE':
      return r.minutesApart ? `The same amount went to the same payee ${r.minutesApart} minute${r.minutesApart === 1 ? '' : 's'} earlier. Charged twice?` : 'The same amount went to the same payee a moment earlier. Charged twice?'
    case 'BIG_FOR_MERCHANT':
      return `Much more than usual here. You normally spend about ${moneyAuto(r.typical)} (${count(r.timesBefore ?? 0)} payments).`
    case 'NEW_PAYEE_BIG':
      return 'A large first payment to someone new.'
    case 'FOREIGN':
      return `Charged in ${r.currency}${r.originalAmount != null ? ` (${new Intl.NumberFormat('en-IN', { style: 'currency', currency: r.currency ?? 'USD' }).format(r.originalAmount)})` : ''}. Expect a forex markup on the bill.`
    case 'LATE_NIGHT':
      return `Paid at ${time(item.at)}, late at night. Was this you?`
  }
}

/** Recent payments that look wrong or risky, judged against my own history, and refunds I'm waiting for. */
export default function Unusual() {
  const q = useQuery({ queryKey: ['unusual'], queryFn: () => api<Data>('/unusual') })
  const [txn, setTxn] = useState<number | null>(null)
  const d = q.data
  const waiting = d?.refunds.filter((r) => r.status !== 'ARRIVED') ?? []
  const arrived = d?.refunds.filter((r) => r.status === 'ARRIVED') ?? []

  return (
    <>
      <Page>
        <PageHeader up={{ to: '/', label: 'Home' }} title="Unusual activity" subtitle="Recent payments worth a second look" />
        {!d ? (
          <PageSkeleton />
        ) : (
          <>
            {d.items.length === 0 ? (
              <Empty icon={ShieldCheck} title="Nothing unusual">
                The last 60 days look normal: no double charges, foreign payments or amounts far above your usual.
              </Empty>
            ) : (
              <div className="space-y-2">
                {d.items.map((i) => (
                  <ItemCard key={i.key} item={i} onOpen={setTxn} />
                ))}
              </div>
            )}

            {waiting.length > 0 && (
              <Section title="Refunds you're waiting for">
                <RefundList refunds={waiting} onOpen={setTxn} />
              </Section>
            )}
            {arrived.length > 0 && (
              <Section title="Refunds that arrived">
                <RefundList refunds={arrived} onOpen={setTxn} />
              </Section>
            )}
            <p className="ink-3 mt-5 px-1 text-small">
              Checks the last 60 days against your own history. To watch for a refund, open the payment and tap “I'm expecting a refund for this”.
            </p>
          </>
        )}
        <TxnSheetById id={txn} onClose={() => setTxn(null)} />
      </Page>
    </>
  )
}

function ItemCard({ item, onOpen }: { item: UnusualItem; onOpen: (id: number) => void }) {
  const fine = useMoneyMutation(() => api('/watch/dismiss', { body: { key: item.key } }))
  const Icon = reasonIcon[item.reasons[0].kind]
  return (
    <Card className="p-4">
      <div className="flex gap-3">
        <IconBadge icon={Icon} size="sm" tone="attention" />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="truncate text-body font-semibold">{item.name ?? 'Payment'}</p>
            <p className="tabular shrink-0 text-body font-semibold">{moneyAuto(item.amount)}</p>
          </div>
          <p className="ink-2 text-small">
            {dateTime(item.at)} · {item.account}
          </p>
          <ul className="mt-1.5 space-y-1">
            {item.reasons.map((r) => (
              <li key={r.kind} className="text-small leading-relaxed">
                {reasonText(r, item)}
              </li>
            ))}
          </ul>
          <div className="mt-2 flex gap-4 text-small font-medium">
            <TextButton onClick={() => onOpen(item.txnId)}>Open entry</TextButton>
            {item.reasons[0].otherTxnId && <TextButton onClick={() => onOpen(item.reasons[0].otherTxnId!)}>Compare</TextButton>}
            <button className="link ink-2" disabled={fine.isPending} onClick={() => fine.mutate(undefined)}>
              Looks fine
            </button>
          </div>
        </div>
      </div>
    </Card>
  )
}

function RefundList({ refunds, onOpen }: { refunds: RefundWatch[]; onOpen: (id: number) => void }) {
  return (
    <List>
      {refunds.map((r) => (
        <button key={r.txnId} className="row flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => onOpen(r.txnId)}>
          <IconBadge icon={ArrowCounterClockwise} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-body font-medium">{r.name ?? 'Payment'}</span>
            <span className="ink-2 block truncate text-small">
              {r.status === 'ARRIVED' ? `Came back ${shortDate(r.refundedAt!)}` : `Paid ${shortDate(r.paidAt)} · expected by ${shortDate(r.expectedBy)}`}
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="tabular block text-body font-semibold">{moneyAuto(r.status === 'ARRIVED' ? r.refunded : r.amount)}</span>
            <Badge tone={r.status === 'ARRIVED' ? 'positive' : r.status === 'LATE' ? 'negative' : 'attention'}>{r.status === 'ARRIVED' ? 'arrived' : r.status === 'LATE' ? 'late' : 'waiting'}</Badge>
          </span>
        </button>
      ))}
    </List>
  )
}
