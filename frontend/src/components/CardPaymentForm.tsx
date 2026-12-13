import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { api, type Account, type CardPaymentMatch, type Direction } from '../api'
import { dateTime, toLocalInput, fromLocalInput } from '../format'
import { useAccounts, useMoneyMutation } from '../hooks'
import { DateTimePicker } from './DatePicker'
import { accountOptions } from './options'
import { Button, Dropdown, ErrorText, Field, Input, TextButton } from './ui'
import { DueSummary } from './DueSummary'

export function CardPaymentForm({ account, done }: { account: Account; done: () => void }) {
  const accounts = useAccounts()
  const sources = accounts.data?.filter((candidate) => !candidate.card && !candidate.archived) ?? []
  const [when, setWhen] = useState(() => toLocalInput())
  const [sourceId, setSourceId] = useState(0)
  const [amount, setAmount] = useState(String(account.card?.remainingDue || ''))
  const validAmount = /^\d+(\.\d{1,2})?$/.test(amount) && Number(amount) > 0
  const payment = { sourceId, cardId: account.id, amount: Number(amount), paidAt: fromLocalInput(when) }
  const matches = useQuery({
    queryKey: ['card-payment', payment],
    queryFn: () => api<CardPaymentMatch[]>('/transactions/card-payment/review', { body: payment }),
    enabled: !!sourceId && validAmount,
  })
  const save = useMoneyMutation('ledger', (choices: PaymentChoices) => api('/transactions/card-payment', { body: {
    ...payment, reviewedIds: matches.data?.map((match) => match.id), debitId: choices.DEBIT, creditId: choices.CREDIT,
  } }), done)
  return (
    <div className="flex flex-1 flex-col gap-4">
      <p className="font-semibold wrap-anywhere">{account.name}</p>
      <DueSummary card={account.card!} />
      <fieldset disabled={save.isPending} className="min-w-0 space-y-4">
        <Field label="Amount paid">
          <Input required inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
        </Field>
        {amount && !validAmount && <p role="alert" className="text-small text-negative">Enter a positive amount with up to two decimals.</p>}
        <Dropdown label="Paid from" value={sourceId} onChange={setSourceId} options={accountOptions(sources)}>
          {sources.find((source) => source.id === sourceId)?.name ?? 'Paid from'}
        </Dropdown>
        {accounts.data && !sources.length && <p>Add a bank or cash account first.</p>}
        <Field label="Paid on"><DateTimePicker value={when} onChange={setWhen} label="Paid on" /></Field>
      </fieldset>
      <ErrorText error={accounts.error ?? matches.error ?? save.error} />
      {matches.isFetching && <p role="status">Checking payments…</p>}
      {matches.isError && <TextButton onClick={() => matches.refetch()}>Retry</TextButton>}
      {!matches.isFetching && !matches.isError && matches.data && validAmount && sourceId > 0 ? (
        <PaymentReview key={JSON.stringify([payment, matches.data])} matches={matches.data}
          pending={save.isPending} onSave={(choices) => save.mutate(choices, { onError: () => matches.refetch() })} />
      ) : (
        <Button className="mt-auto w-full" disabled>Record payment</Button>
      )}
    </div>
  )
}

type PaymentChoices = Partial<Record<Direction, number | null>>

function PaymentReview({ matches, pending, onSave }: {
  matches: CardPaymentMatch[]
  pending: boolean
  onSave: (choices: PaymentChoices) => void
}) {
  const [choices, setChoices] = useState<PaymentChoices>({})
  const directions = (['DEBIT', 'CREDIT'] as const).filter((direction) => matches.some((match) => match.direction === direction))
  const ready = directions.every((direction) => choices[direction] !== undefined)
  const linking = choices.DEBIT != null || choices.CREDIT != null
  return (
    <div className="flex flex-1 flex-col gap-3">
      {directions.map((direction) => (
        <fieldset key={direction} disabled={pending}>
          <legend className="font-semibold">{direction === 'DEBIT' ? 'Matching payments' : 'Matching card credits'}</legend>
          {matches.filter((match) => match.direction === direction).map((match) => (
            <label key={match.id} className="flex min-h-11 items-center gap-3 py-1">
              {!match.linked && <input type="radio" name={direction} checked={choices[direction] === match.id}
                onChange={() => setChoices({ ...choices, [direction]: match.id })} />}
              <span className="min-w-0 wrap-anywhere">{match.counterparty ?? 'Payment'} · {dateTime(match.occurredAt)}
                {match.linked && <strong className="block text-small">Already linked</strong>}
              </span>
            </label>
          ))}
          <label className="flex min-h-11 items-center gap-3">
            <input type="radio" name={direction} checked={choices[direction] === null}
              onChange={() => setChoices({ ...choices, [direction]: null })} />
            Record separately
          </label>
        </fieldset>
      ))}
      {linking ? <p className="ink-2 text-small">Linked entries count as a transfer, excluded from income and spending.</p> : null}
      <Button className="mt-auto w-full" disabled={!ready || pending} onClick={() => onSave(choices)}>
        {pending ? 'Saving…' : linking ? 'Link payment' : 'Record payment'}
      </Button>
    </div>
  )
}
