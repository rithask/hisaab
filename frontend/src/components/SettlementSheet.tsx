import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { api, type Person, type Txn } from '../api'
import { dateTime, firstName, fromLocalInput, money, toLocalInput } from '../format'
import { useMoneyMutation } from '../hooks'
import { DateTimePicker } from './DatePicker'
import { standing } from './PaidBy'
import { Button, ErrorText, Field, Input, List, QueryError, Segmented, Sheet } from './ui'

export default function SettlementSheet({ person, onClose }: { person: Person | null; onClose: () => void }) {
  return (
    <Sheet open={!!person} onClose={onClose} title={person ? `Settle up with ${firstName(person.name)}` : ''}>
      {person && <SettlementForm person={person} onClose={onClose} />}
    </Sheet>
  )
}

function SettlementForm({ person, onClose }: { person: Person; onClose: () => void }) {
  // Freeze the balance used for the preview until the user closes this form.
  const [balance] = useState(person.outstanding)
  const [direction, setDirection] = useState<'IN' | 'OUT'>(balance < 0 ? 'OUT' : 'IN')
  const [amount, setAmount] = useState(String(Math.abs(balance)))
  const [source, setSource] = useState<'link' | 'cash'>('link')
  const [selectedId, setSelectedId] = useState<number>()
  const [search, setSearch] = useState('')
  const [when, setWhen] = useState(toLocalInput())
  const [note, setNote] = useState('')
  const payments = useQuery({
    queryKey: ['open-payments', person.id, direction],
    queryFn: () => api<Txn[]>(`/people/${person.id}/open-payments?direction=${direction}`),
    enabled: source === 'link',
  })
  const first = firstName(person.name)
  const value = Number(amount)
  const remaining = balance + (direction === 'OUT' ? value : -value)
  const linked = source === 'link' ? payments.data?.find((txn) => txn.id === selectedId) : undefined
  const matches = payments.data?.filter((txn) =>
    [txn.counterparty, txn.description, txn.account?.name, txn.amount].join(' ').toLowerCase().includes(search.trim().toLowerCase()),
  )
  const validAmount = /^\d+(\.\d{1,2})?$/.test(amount) && value > 0
  const valid = validAmount && (source === 'cash' ? !!when : !!linked && value <= linked.amount && !payments.error)
  const save = useMoneyMutation('ledger',
    () =>
      api('/settlements', {
        body: {
          personId: person.id,
          direction,
          amount: value,
          expectedBalance: balance,
          txnId: linked?.id,
          settledAt: linked ? undefined : fromLocalInput(when),
          note: linked ? undefined : note,
        },
      }),
    onClose,
  )

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (valid && !save.isPending) save.mutate(undefined)
      }}
    >
      <Segmented<'IN' | 'OUT'>
        className="w-full"
        value={direction}
        onChange={(next) => {
          setDirection(next)
          setSelectedId(undefined)
          setSearch('')
        }}
        options={[
          { value: 'IN', label: 'Received' },
          { value: 'OUT', label: 'Paid' },
        ]}
      />
      <Field label={direction === 'IN' ? `Received from ${first} (₹)` : `Paid to ${first} (₹)`}>
        <Input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
      </Field>
      {validAmount && (
        <div className="rounded-box bg-surface-2 p-3 text-label">
          {standing(balance, first)} → <strong>{standing(remaining, first)}</strong>
          {balance * remaining < -0.005 && Math.abs(remaining) >= 0.005 && <p className="text-attention">This reverses who owes whom.</p>}
        </div>
      )}
      <Segmented<'link' | 'cash'>
        className="w-full"
        value={source}
        onChange={setSource}
        options={[
          { value: 'link', label: 'Link payment' },
          { value: 'cash', label: 'Cash or untracked' },
        ]}
      />
      {source === 'cash' ? (
        <>
          <p className="ink-2 text-small">Only the split balance changes.</p>
          <DateTimePicker value={when} max={toLocalInput()} onChange={setWhen} label="Date" />
          <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Note (optional)" aria-label="Note" />
        </>
      ) : linked ? (
        <>
          <button className="row w-full rounded-box bg-surface-2 p-3 text-left" type="button" onClick={() => setSelectedId(undefined)}>
            <span className="float-right text-accent">Change</span>
            {linked.counterparty ?? linked.description ?? 'Payment'} · {money(linked.amount)}
            <p className="ink-2 text-small">
              {dateTime(linked.occurredAt)} · {linked.account?.name}
            </p>
          </button>
          {value > linked.amount && (
            <p role="alert" className="text-negative">
              Amount exceeds this payment.
            </p>
          )}
          <p className="ink-2 text-small">The linked amount is excluded from spending and income.</p>
        </>
      ) : (
        <>
          <QueryError error={payments.error} retry={() => payments.refetch()} />
          {payments.isLoading && <p>Looking for payments…</p>}
          {payments.data && (
            <Input
              type="search"
              aria-label="Search recent payments"
              placeholder="Search recent payments"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          )}
          {matches?.length === 0 && <p className="ink-2 text-small">No matching recent payments.</p>}
          <List>
            {matches?.map((txn) => (
              <button
                type="button"
                key={txn.id}
                className="row block w-full px-4 py-3 text-left"
                onClick={() => {
                  setSelectedId(txn.id)
                  if (value > txn.amount) setAmount(String(txn.amount))
                }}
              >
                <strong className="float-right tabular">{money(txn.amount)}</strong>
                {txn.counterparty ?? txn.description ?? 'Payment'}
                <p className="ink-2 text-small">
                  {dateTime(txn.occurredAt)} · {txn.account?.name}
                </p>
              </button>
            ))}
          </List>
        </>
      )}
      <ErrorText error={save.error} />
      <Button type="submit" className="w-full" disabled={!valid} pending={save.isPending}>
        Record payment
      </Button>
    </form>
  )
}
