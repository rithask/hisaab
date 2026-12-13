import { useState } from 'react'
import { api, type Account } from '../api'
import { ymd } from '../format'
import { useMoneyMutation } from '../hooks'
import { CardPaymentForm } from './CardPaymentForm'
import { DatePicker } from './DatePicker'
import { DueSummary } from './DueSummary'
import { Button, Card, ErrorText, Field, Input, Sheet, TextButton } from './ui'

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
        {action === 'payment' && <CardPaymentForm account={account} done={close} />}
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
