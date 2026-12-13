import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { api, type Account } from '../api'
import { money, fromLocalInput, toLocalInput } from '../format'
import { useMoneyMutation } from '../hooks'
import { DateTimePicker } from './DatePicker'
import { DueSummary } from './DueSummary'
import { Button, ErrorText, Field, Input } from './ui'

export function BalanceForm({ account, onDone }: { account: Account; onDone: () => void }) {
  const [value, setValue] = useState(String(account.balance))
  const [initial] = useState(() => toLocalInput())
  const [when, setWhen] = useState(initial)
  const at = when === initial ? undefined : fromLocalInput(when)
  const past = useQuery({
    queryKey: ['balance', account.id, at], enabled: !!at,
    queryFn: () => api<number>(`/accounts/${account.id}/balance?at=${at}`),
  })
  const expected = at ? past.data : account.balance
  const [reason, setReason] = useState('')
  const actual = Number(value)
  const valid = /^-?\d+(\.\d{1,2})?$/.test(value) && Number.isFinite(actual)
  const difference = expected == null ? 0 : actual - expected
  const canSave = valid && difference !== 0 && !past.isFetching && !past.isError
  const save = useMoneyMutation('ledger',
    () => api(`/accounts/${account.id}/balance`, { body: { expected, at, actual, reason: reason.trim() } }),
    onDone,
  )
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (canSave && !save.isPending) save.mutate(undefined) }}>
      <p className="font-semibold wrap-anywhere">{account.name}</p>
      <p>Today’s {account.card ? 'outstanding' : 'balance'} · {money(account.balance)}</p>
      {account.card && <DueSummary card={account.card} />}
      <Field label="As of">
        <DateTimePicker value={when} max={toLocalInput()} onChange={(v) => { setWhen(v); setValue(v === initial ? String(account.balance) : '') }} />
      </Field>
      {at && expected != null && <p className="ink-2 text-small">Recorded at that time · {money(expected)}</p>}
      <Field label={account.card ? 'Actual total outstanding' : 'Actual balance'} hint={account.card ? 'Include unbilled purchases. Enter credits as negative.' : undefined}>
        <Input autoFocus required inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
      </Field>
      {value && !valid && <p role="alert" className="text-small text-negative">Enter an amount with up to two decimals.</p>}
      <Field label="Reason (optional)">
        <Input value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {valid && difference !== 0 && (
        <p className="ink-2 text-label">
          {difference > 0 ? 'Increase' : 'Decrease'} by {money(Math.abs(difference))}. Excluded from income, spending and payments.
        </p>
      )}
      <ErrorText error={past.error ?? save.error} />
      <Button type="submit" className="w-full" disabled={save.isPending || !canSave}>Save adjustment</Button>
    </form>
  )
}
