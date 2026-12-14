import { ClockCounterClockwise, PencilSimple, Receipt, SlidersHorizontal } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api, qs, type Account, type CardBill, type Page, type Txn } from '../api'
import { formatDay, money, shortDate } from '../format'
import { DueSummary } from './DueSummary'
import TxnRow from './TxnRow'
import { Button, ErrorText, List, MoreRow, Section, Skeleton } from './ui'

export type AccountScreen = 'details' | 'edit' | 'adjust' | 'payment' | 'statement' | 'history' | Txn

export function AccountDetails({ account, onSelect }: {
  account: Account
  onSelect: (screen: AccountScreen) => void
}) {
  const { card, archived } = account
  const credit = card && account.balance < 0
  const label = credit ? 'Credit balance' : card ? 'Outstanding' : 'Balance'
  return (
    <div className="space-y-5">
      <div className="text-center">
        <h2 className="text-title font-semibold wrap-anywhere">{account.name}</h2>
        {account.last4 && <p className="ink-2 text-small">•• {account.last4}</p>}
        <p className="ink-2 mt-4 text-small">{label}</p>
        <p className="display text-heading wrap-anywhere">{money(credit ? -account.balance : account.balance)}</p>
      </div>
      {card && !archived && (
        <div className="rounded-box bg-surface-2 p-4">
          <DueSummary card={card} />
          {card.creditLimit != null && <p className="ink-2 text-small">Credit limit · {money(card.creditLimit)}</p>}
          <Button className="mt-2 w-full" variant={card.remainingDue ? 'primary' : 'ghost'} onClick={() => onSelect('payment')}>
            Record payment
          </Button>
        </div>
      )}
      <List>
        {!archived && (
          <MoreRow icon={SlidersHorizontal} onClick={() => onSelect('adjust')}>
            {card ? 'Adjust outstanding' : 'Adjust balance'}
          </MoreRow>
        )}
        {card && !archived && <MoreRow icon={Receipt} onClick={() => onSelect('statement')}>Edit bill</MoreRow>}
        {card && <MoreRow icon={ClockCounterClockwise} onClick={() => onSelect('history')}>Bill history</MoreRow>}
        <MoreRow icon={PencilSimple} onClick={() => onSelect('edit')}>Edit account</MoreRow>
      </List>
      <RecentActivity accountId={account.id} onOpen={onSelect} />
    </div>
  )
}

function RecentActivity({ accountId, onOpen }: { accountId: number; onOpen: (transaction: Txn) => void }) {
  const filters = { accountId, includeTransfers: true }
  const recent = useQuery({
    queryKey: ['transactions', 'recent', accountId],
    queryFn: () => api<Page<Txn>>('/transactions' + qs({ ...filters, size: 3 })),
  })
  const all = <Link className="link tap text-label font-semibold text-accent" to={'/transactions' + qs(filters)}>See all</Link>
  return (
    <Section title="Recent activity" action={all}>
      {/* Reserve the three-row preview so the centred dialog stays put as data arrives. */}
      <div className="sm:min-h-56">
        {recent.isLoading && <Skeleton className="h-16 sm:h-56" />}
        <ErrorText error={recent.error} />
        {recent.data?.items.length === 0 && <p className="ink-2 text-label">No transactions yet</p>}
        {!!recent.data?.items.length && (
          <List>
            {recent.data.items.map((transaction) => (
              <TxnRow key={transaction.id} t={transaction} showDate onClick={() => onOpen(transaction)} />
            ))}
          </List>
        )}
      </div>
    </Section>
  )
}

export function BillHistory({ account }: { account: Account }) {
  const bills = useQuery({
    queryKey: ['accounts', account.id, 'statements'],
    queryFn: () => api<CardBill[]>(`/accounts/${account.id}/statements`),
  })
  return (
    <Section title={account.name}>
      {bills.isLoading && <Skeleton className="h-16" />}
      <ErrorText error={bills.error} />
      {bills.data?.length === 0 && <p className="ink-2 text-label">No statements yet</p>}
      {!!bills.data?.length && (
        <List>
          {bills.data.map((bill) => (
            <div key={bill.date} className="flex flex-wrap justify-between gap-2 p-4">
              <div>
                <p className="font-semibold">{formatDay(bill.date, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                <p className="ink-2 text-small">{bill.source}{bill.due && ` · Due ${shortDate(bill.due)}`}</p>
              </div>
              <div className="tabular text-right">
                <p className="font-semibold">{money(bill.total)}</p>
                {bill.minimum != null && <p className="ink-2 text-small">Minimum {money(bill.minimum)}</p>}
              </div>
            </div>
          ))}
        </List>
      )}
    </Section>
  )
}
