import { useQuery } from '@tanstack/react-query'
import { Check, PencilSimple, Receipt, Trash, Users, X } from '@phosphor-icons/react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, type Person, type Settlement, type Txn } from '../api'
import {
  Avatar,
  BigMoney,
  Button,
  Card,
  ChangedValue,
  Confirm,
  QueryError,
  Empty,
  ErrorText,
  IconButton,
  List,
  Page,
  PageHeader,
  PageSkeleton,
  Section,
  Sheet,
} from '../components/ui'
import { dateTime, money, firstName } from '../format'
import { useMoneyMutation } from '../hooks'
import SettlementSheet from '../components/SettlementSheet'
import { PaidByForm } from '../components/PaidBy'
import TxnSheet, { AddTxnSheet } from '../components/TxnSheet'
import TxnRow from '../components/TxnRow'
import { useWideLayout } from '../components/DetailPanel'
import People, { PersonSheet } from './People'

interface Detail {
  person: Person
  shares: { shareId: number; amount: number; txn: Txn }[]
  settlements: Settlement[]
  paidForMe: Txn[]
}

/** One line of the history with someone; delta is what it does to what they owe me. */
interface Line {
  key: string
  at: string
  title: string
  sub: string
  delta: number
  txn?: Txn
  settlement?: Settlement
}

export default function PersonDetail() {
  const { id } = useParams()
  const wide = useWideLayout()
  const nav = useNavigate()
  const d = useQuery({ queryKey: ['person', id], queryFn: () => api<Detail>(`/people/${id}`) })
  const [sheet, setSheet] = useState<'payment' | 'expense' | 'new' | 'theyPaid' | 'iPaid' | 'edit' | null>(null)
  const [open, setOpen] = useState<Txn | null>(null)
  const archive = useMoneyMutation('ledger',
    (archived: boolean) => api(`/people/${id}/archive?archived=${archived}`, { method: 'PUT' }),
    () => nav('/people'),
  )
  const remove = useMoneyMutation('ledger',
    () => api(`/people/${id}`, { method: 'DELETE' }),
    () => nav('/people'),
  )
  const delSettlement = useMoneyMutation('ledger', (sid: number) => api(`/settlements/${sid}`, { method: 'DELETE' }))
  const confirmSettlement = useMoneyMutation('ledger', (sid: number) => api(`/settlements/${sid}/confirm`, { method: 'POST' }))
  const rejectSettlement = useMoneyMutation('ledger', (sid: number) => api(`/settlements/${sid}/reject`, { method: 'POST' }))

  if (d.error) return <QueryError error={d.error} retry={() => d.refetch()} />
  if (!d.data) return <PageSkeleton />
  const { person: p, shares, settlements, paidForMe } = d.data
  const first = firstName(p.name)
  const hasHistory = shares.length > 0 || paidForMe.length > 0 || settlements.length > 0

  const lines: Line[] = [
    ...shares.map((s) => ({
      key: `s${s.shareId}`,
      at: s.txn.occurredAt,
      title: s.txn.counterparty ?? s.txn.description ?? 'Payment',
      sub: `You paid ${money(s.txn.amount)} · ${first}'s share`,
      delta: s.amount,
      txn: s.txn,
    })),
    ...paidForMe.map((t) => ({
      key: `p${t.id}`,
      at: t.occurredAt,
      title: t.counterparty ?? t.category?.name ?? 'Something',
      sub: `${first} paid ${money(t.paidTotal ?? t.amount)} · your share`,
      delta: -t.amount,
      txn: t,
    })),
    ...settlements
      .filter((s) => s.status !== 'REJECTED')
      .map((s) => ({
        key: `m${s.id}`,
        at: s.settledAt,
        title:
          s.status === 'SUGGESTED'
            ? s.direction === 'OUT'
              ? `Paying ${first} back?`
              : `${first} paying you back?`
            : s.direction === 'OUT'
              ? `You paid ${first} back`
              : `${first} paid you back`,
        sub: [s.txnCounterparty && `“${s.txnCounterparty}”`, s.note].filter(Boolean).join(' · ') || 'Payment',
        delta: s.status === 'CONFIRMED' ? (s.direction === 'OUT' ? s.amount : -s.amount) : 0,
        settlement: s,
      })),
  ].sort((a, b) => b.at.localeCompare(a.at))

  const v = Math.round(p.outstanding * 100) / 100
  return (
    <div className="grid grid-cols-1 gap-x-6 xl:grid-cols-2">
      {wide && <People compact />}
      <Page className="min-w-0">
        <PageHeader
          up={{ to: '/people', label: 'Splits' }}
          title=""
          action={<IconButton icon={PencilSimple} label="Edit" onClick={() => setSheet('edit')} />}
        />
        <div className="-mt-6 flex flex-col items-center text-center">
          <Avatar name={p.name} size={76} />
          <h1 className="mt-3 text-subheading font-bold">{p.name}</h1>
          {p.upiName && <p className="ink-2 text-caption">UPI: {p.upiName}</p>}
        </div>

        <Card className="mt-5 p-5 text-center">
          <div role="status" aria-atomic="true">
            <p className="ink-2 text-small font-medium">{v > 0 ? `${first} owes you` : v < 0 ? `You owe ${first}` : 'All square'}</p>
            <ChangedValue key={p.id} value={v}>
              <BigMoney value={Math.abs(v)} className={v < 0 ? 'mt-1 text-display-sm leading-tight text-negative' : 'mt-1 text-display-sm leading-tight'} />
            </ChangedValue>
          </div>
          {v !== 0 && (
            <Button className="mt-4 w-full" onClick={() => setSheet('payment')}>
              Settle up
            </Button>
          )}
          {!p.archived && (
            <Button className="mt-2 w-full" variant="secondary" onClick={() => setSheet('expense')}>
              Add expense
            </Button>
          )}
        </Card>

        <Section title="History">
          {lines.length === 0 ? (
            <Empty icon={Users} title="Nothing yet">
              When one of you pays for both, record it with “I paid” or “{first} paid”. The balance above keeps track.
            </Empty>
          ) : (
            <>
              <List>
                {lines.map((l) => (
                  <div key={l.key} className="flex items-center gap-3 px-4 py-3">
                    <Confirm
                      ask="Remove this payment?"
                      yes="Remove"
                      busy={delSettlement.isPending}
                      onYes={() => l.settlement && delSettlement.mutate(l.settlement.id)}
                    >
                      {(ask) => (
                        <>
                          <button className="min-w-0 flex-1 text-left" disabled={!l.txn} onClick={() => l.txn && setOpen(l.txn)}>
                            <p className="truncate text-body font-semibold">{l.title}</p>
                            <p className="ink-2 truncate text-caption">
                              {dateTime(l.at)} · {l.sub}
                            </p>
                          </button>
                          {l.settlement && l.settlement.status === 'SUGGESTED' ? (
                            <span className="flex shrink-0 items-center gap-1.5">
                              <span className="tabular mr-1 text-body font-semibold">{money(l.settlement.amount)}?</span>
                              <IconButton icon={X} label="Not a repayment" size="sm" onClick={() => rejectSettlement.mutate(l.settlement!.id)} />
                              <IconButton
                                icon={Check}
                                label="Confirm repayment"
                                size="sm"
                                variant="primary"
                                onClick={() => confirmSettlement.mutate(l.settlement!.id)}
                              />
                            </span>
                          ) : (
                            <span className="tabular shrink-0 text-body font-semibold">
                              {l.delta >= 0 ? '+' : '−'}
                              {money(Math.abs(l.delta))}
                            </span>
                          )}
                          {l.settlement && l.settlement.status === 'CONFIRMED' && (
                            <button className="ink-3 p-1" onClick={ask} aria-label="Remove payment">
                              <Trash size={16} />
                            </button>
                          )}
                        </>
                      )}
                    </Confirm>
                  </div>
                ))}
              </List>
              <p className="ink-3 mt-2 px-1 text-caption">+ adds to what {first} owes you; − takes it off.</p>
            </>
          )}
        </Section>

        {p.archived ? (
          <Button variant="secondary" className="mt-8 w-full" disabled={archive.isPending} onClick={() => archive.mutate(false)}>
            Unarchive
          </Button>
        ) : hasHistory ? (
          v === 0 && (
            <Confirm ask="Hide this person and keep their history?" yes="Archive" busy={archive.isPending} onYes={() => archive.mutate(true)}>
              {(ask) => <Button variant="secondary" className="mt-8 w-full" onClick={ask}>Archive person</Button>}
            </Confirm>
          )
        ) : (
          <Confirm ask={`Delete ${p.name}?`} yes="Delete" busy={remove.isPending} onYes={() => remove.mutate(undefined)}>
            {(ask) => <Button variant="danger" className="mt-8 w-full" onClick={ask}>Delete person</Button>}
          </Confirm>
        )}
        <ErrorText error={remove.error ?? archive.error} />

        <SettlementSheet person={sheet === 'payment' ? p : null} onClose={() => setSheet(null)} />
        <Sheet half open={sheet === 'expense'} title="Add expense" onClose={() => setSheet(null)}>
          <div className="space-y-3">
            <Button className="w-full" onClick={() => setSheet('iPaid')}>
              <Receipt size={17} /> Existing payment
            </Button>
            <Button variant="secondary" className="w-full" onClick={() => setSheet('new')}>
              New shared expense
            </Button>
            <Button variant="secondary" className="w-full" onClick={() => setSheet('theyPaid')}>
              <Users size={17} /> {first} paid
            </Button>
          </div>
        </Sheet>
        <AddTxnSheet open={sheet === 'new'} personId={p.id} onClose={() => setSheet(null)} />
        <Sheet open={sheet === 'theyPaid'} onClose={() => setSheet(null)} title={`${first} paid`}>
          {sheet === 'theyPaid' && <PaidByForm person={p} onDone={() => setSheet(null)} />}
        </Sheet>
        <Sheet half open={sheet === 'iPaid'} onClose={() => setSheet(null)} title="Which payment?">
          {sheet === 'iPaid' && <PickPayment first={first} onPick={(t) => (setSheet(null), setOpen(t))} />}
        </Sheet>
        <PersonSheet open={sheet === 'edit'} onClose={() => setSheet(null)} person={p} />
        <TxnSheet txn={open} onClose={() => setOpen(null)} />
      </Page>
    </div>
  )
}

/** "Split a payment": pick one of my payments; its sheet has the split editor. */
function PickPayment({ first, onPick }: { first: string; onPick: (t: Txn) => void }) {
  const q = useQuery({ queryKey: ['transactions', 'to-split'], queryFn: () => api<{ items: Txn[] }>('/transactions?direction=DEBIT&size=40') })
  const list = (q.data?.items ?? []).filter((t) => !t.paidBy && !t.transfer && !t.sharedAmount)
  return (
    <div>
      <QueryError error={q.error} retry={() => q.refetch()} />
      <p className="ink-2 mb-3 px-1 text-label">Pick what you paid for, then tap Split with friends and choose {first}.</p>
      <List>
        {list.map((t) => (
          <TxnRow key={t.id} t={t} onClick={() => onPick(t)} showDate />
        ))}
        {q.data && list.length === 0 && <p className="ink-2 p-5 text-center text-label">No recent payments to split.</p>}
      </List>
    </div>
  )
}
