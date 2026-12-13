import { useState } from 'react'
import { api, type Account } from '../api'
import { money, shortDate, ymd, toLocalInput, fromLocalInput } from '../format'
import { useAccounts, useMoneyMutation } from '../hooks'
import { DatePicker, DateTimePicker } from './DatePicker'
import { accountOptions } from './options'
import { Button, Card, Dropdown, ErrorText, Field, Input, Sheet, TextButton } from './ui'

export function DueSummary({ card }: { card: NonNullable<Account['card']> }) {
  if (card.remainingDue == null) return <p className="ink-2 text-small">Statement amount unknown</p>
  const estimated = card.statementSource === 'Estimated'
  const overdue = card.remainingDue > 0 && card.dueDate && card.daysToDue < 0
  return (
    <div className="text-small">
      <p className={overdue ? 'font-semibold text-negative' : 'font-semibold'}>
        {estimated ? 'Estimated due' : 'Remaining due'} · {money(card.remainingDue)}
        {card.remainingDue > 0 && card.dueDate && ` · ${overdue ? 'Overdue since' : 'Due'} ${shortDate(card.dueDate)}`}
        {!estimated && !card.remainingDue && !!card.statementAmount && ' · Bill paid'}
      </p>
      {card.remainingDue > card.outstanding && card.remainingDue > 0 && (
        <p className="text-attention">Due exceeds outstanding. Check for missing credits.</p>
      )}
      <details className="ink-2">
        <summary className="pressable cursor-pointer py-3 font-medium text-accent">Bill breakdown</summary>
        <dl className="space-y-1 tabular">
          <div className="flex flex-wrap justify-between gap-x-2">
            <dt>{card.statementSource === 'Notified' ? 'Bill from alert' : `${card.statementSource} bill`}</dt>
            <dd>{money(card.statementAmount)}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-2"><dt>Payments &amp; credits</dt><dd>{money(card.paidSinceStatement)}</dd></div>
          <div className="flex flex-wrap justify-between gap-x-2"><dt>Unbilled purchases</dt><dd>{money(card.spentThisCycle)}</dd></div>
          {card.minimumDue != null && <div className="flex flex-wrap justify-between gap-x-2"><dt>Original minimum due</dt><dd>{money(card.minimumDue)}</dd></div>}
          {card.nextStatement && <div className="flex justify-between"><dt>Next statement</dt><dd>{shortDate(card.nextStatement)}</dd></div>}
        </dl>
      </details>
    </div>
  )
}

export function CardActions({ account, onAdjust }: { account: Account; onAdjust: () => void }) {
  const [action, setAction] = useState<'statement' | 'payment' | null>(null)
  const close = () => setAction(null)
  return (
    <Card className="mt-2 space-y-2 p-4">
      <DueSummary card={account.card!} />
      <div className="flex flex-wrap justify-between gap-2">
        <TextButton onClick={onAdjust}>Adjust</TextButton>
        <TextButton onClick={() => setAction('statement')}>Edit bill</TextButton>
        <TextButton onClick={() => setAction('payment')}>Record payment</TextButton>
      </div>
      <Sheet open={!!action} onClose={close} title={action === 'statement' ? 'Edit bill' : 'Record payment'}>
        {action === 'payment' && <Payment account={account} done={close} />}
        {action === 'statement' && <Statement account={account} done={close} />}
      </Sheet>
    </Card>
  )
}

function Statement({ account, done }: { account: Account; done: () => void }) {
  const card = account.card!
  const [date, setDate] = useState(card.lastStatement ?? ymd())
  const [due, setDue] = useState(card.dueDate ?? '')
  const [amount, setAmount] = useState(String(card.statementAmount ?? ''))
  const [minimum, setMinimum] = useState(String(card.minimumDue ?? ''))
  const save = useMoneyMutation(() => api(`/accounts/${account.id}/statement`, {
    method: 'PUT', body: { date, due, amount: Number(amount), minimum: minimum ? Number(minimum) : null },
  }), done)
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined) }}>
      <p>{account.name} · Enter the bill before payments and credits.</p>
      <Field label="Statement date"><DatePicker value={date} onChange={setDate} /></Field>
      <Field label="Due date"><DatePicker value={due} onChange={setDue} min={date} /></Field>
      <Field label="Statement amount"><Input required inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
      <Field label="Minimum due (optional)"><Input inputMode="decimal" value={minimum} onChange={(e) => setMinimum(e.target.value)} /></Field>
      <ErrorText error={save.error} />
      <Button type="submit" disabled={save.isPending || !due || !amount} className="w-full">Save statement</Button>
    </form>
  )
}

function Payment({ account, done }: { account: Account; done: () => void }) {
  const accounts = useAccounts()
  const sources = accounts.data?.filter((a) => !a.card) ?? []
  const [when, setWhen] = useState(toLocalInput())
  const [source, setSource] = useState(0)
  const [amount, setAmount] = useState('')
  const save = useMoneyMutation(() => api('/transactions', { body: {
    accountId: source, toAccountId: account.id, direction: 'DEBIT', transfer: true,
    amount: Number(amount), counterparty: account.name, occurredAt: fromLocalInput(when),
  } }), done)
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined) }}>
      <p>Record a payment already made to {account.name}. If the bank debit is in Activity, open it and mark it as a transfer instead.</p>
      <DueSummary card={account.card!} />
      <Dropdown label="Paid from" value={source} onChange={setSource} options={accountOptions(sources)}>
        {sources.find((a) => a.id === source)?.name ?? 'Choose paying account'}
      </Dropdown>
      <Field label="Paid on"><DateTimePicker value={when} onChange={setWhen} label="Paid on" /></Field>
      <Field label="Amount paid"><Input required inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
      <ErrorText error={accounts.error ?? save.error} />
      <Button className="w-full" type="submit" disabled={!source || !(Number(amount) > 0) || save.isPending}>Record payment</Button>
    </form>
  )
}
