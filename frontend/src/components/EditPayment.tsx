import { useState } from 'react'
import { api, type Txn } from '../api'
import { fromLocalInput, toLocalInput } from '../format'
import { useAccounts, useMoneyMutation } from '../hooks'
import { DateTimePicker } from './DatePicker'
import { accountOptions } from './options'
import { Button, Dropdown, ErrorText, Field, Input, Toggle } from './ui'

export default function EditPayment({ txn, onDone }: { txn: Txn; onDone: (t: Txn) => void }) {
  const accounts = useAccounts()
  const [accountId, setAccount] = useState(txn.account!.id)
  const [remember, setRemember] = useState(false)
  const [amount, setAmount] = useState(String(txn.amount))
  const [when, setWhen] = useState(toLocalInput(txn.occurredAt))
  const selected = accounts.data?.find((a) => a.id === accountId)
  const moved = accountId !== txn.account!.id
  const changed = Number(amount) !== txn.amount
  // Preserve seconds and the bank’s original timestamp unless the user actually edited the date.
  const occurredAt = when !== toLocalInput(txn.occurredAt) ? fromLocalInput(when) : undefined
  const save = useMoneyMutation('ledger',
    () => api<{ txn: Txn }>(`/transactions/${txn.id}`, {
      method: 'PATCH',
      body: { rememberAccount: moved && remember, accountId: moved ? accountId : undefined, amount: changed ? Number(amount) : undefined, occurredAt },
    }),
    (r) => onDone(r.txn),
  )
  const valid = /^\d+(\.\d{1,2})?$/.test(amount) && Number(amount) > 0
  const canSave = valid && Boolean(moved || changed || occurredAt) && !save.isPending
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (canSave) save.mutate(undefined)
      }}
    >
      <Field label="Amount (₹)">
        <Input required inputMode="decimal" aria-invalid={!valid} value={amount} onChange={(e) => setAmount(e.target.value)} />
        {amount && !valid && <span className="text-small text-negative" role="alert">Enter a positive amount with up to two decimals.</span>}
      </Field>
      <Dropdown label="Account" value={accountId} onChange={setAccount} options={accountOptions(accounts.data ?? [])}>
        {selected?.name ?? txn.account!.name}
      </Dropdown>
      <Field label="Date and time">
        <DateTimePicker value={when} onChange={setWhen} label="Date and time" />
      </Field>
      {selected && Date.parse(occurredAt ?? txn.occurredAt) < Date.parse(selected.openingDate) && (
        <p className="text-small text-attention">Before this account’s opening date. This entry won’t affect its current balance.</p>
      )}
      {changed && !!txn.sharedAmount && <p className="ink-2 text-small">Equal and percentage shares will be recalculated. Fixed shares stay the same.</p>}
      {txn.linkedTxnId && <p className="ink-2 text-small">The matching entry will update if Hisaab created it. Separately recorded amounts must agree.</p>}
      {moved && txn.rawEmailId && txn.account?.last4 ? (
        <Toggle checked={remember} onChange={setRemember} label={`Remember for future ${txn.account.institution} alerts ending ${txn.account.last4}`} />
      ) : moved && txn.rawEmailId && <p className="ink-2 text-small">Only this payment will move. To change future alerts, use Teach Hisaab under More.</p>}
      {(moved || occurredAt) && txn.source === 'STATEMENT' && <p className="text-small text-attention">Check this change against the original statement before importing it again.</p>}
      <ErrorText error={accounts.error ?? save.error} />
      <Button type="submit" className="w-full" disabled={!canSave} pending={save.isPending}>Save</Button>
    </form>
  )
}
