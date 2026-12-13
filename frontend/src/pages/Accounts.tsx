import { useQuery } from '@tanstack/react-query'
import { Bank, Plus, Wallet } from '@phosphor-icons/react'
import { useState } from 'react'
import { api, type Account } from '../api'
import AccountForm, { BalanceForm } from '../components/AccountForm'
import { CardActions } from '../components/CardActions'
import BankCard from '../components/BankCard'
import { Empty, IconButton, List, PageHeader, PageSkeleton, Section, Sheet, Page, IconBadge, MORE } from '../components/ui'
import { money } from '../format'


export default function Accounts() {
  const list = useQuery({ queryKey: ['accounts', 'all'], queryFn: () => api<Account[]>('/accounts?includeArchived=true') })
  const [editing, setEditing] = useState<Account | 'new' | null>(null)
  const [correcting, setCorrecting] = useState(false)
  const close = () => { setEditing(null); setCorrecting(false) }
  if (!list.data) return <PageSkeleton />
  const active = list.data.filter((a) => !a.archived)
  const cards = active.filter((a) => a.type === 'CREDIT_CARD')
  const banks = active.filter((a) => a.type !== 'CREDIT_CARD')
  const archived = list.data.filter((a) => a.archived)

  return (
    <Page>
      <PageHeader back={MORE} title="Accounts & cards" action={<IconButton icon={Plus} label="Add account" onClick={() => setEditing('new')} />} />
      {active.length === 0 && <Empty icon={Bank} title="No accounts yet">Add your bank accounts and cards to start tracking.</Empty>}

      {cards.length > 0 && (
        <Section title="Credit cards" className="mt-0">
          <div className="space-y-4">
            {cards.map((a) => (
              <div key={a.id}>
                <BankCard a={a} className="w-full" onClick={() => setEditing(a)} />
                {a.card && <CardActions account={a} onAdjust={() => { setEditing(a); setCorrecting(true) }} />}
              </div>
            ))}
          </div>
        </Section>
      )}

      {banks.length > 0 && (
        <Section title="Bank & cash">
          <List>
            {banks.map((a) => (
              <Row key={a.id} a={a} onClick={() => setEditing(a)} />
            ))}
          </List>
        </Section>
      )}

      {archived.length > 0 && (
        <Section title="Archived">
          <List className="opacity-60">
            {archived.map((a) => (
              <Row key={a.id} a={a} onClick={() => setEditing(a)} />
            ))}
          </List>
        </Section>
      )}

      <Sheet open={!!editing} onClose={close} title={editing === 'new' ? 'Add account' : correcting ? (editing?.card ? 'Adjust outstanding' : 'Adjust balance') : 'Edit account'}>
        {editing && (correcting && editing !== 'new'
          ? <BalanceForm account={editing} onDone={close} />
          : <AccountForm account={editing === 'new' ? undefined : editing} onDone={close} onCorrect={() => setCorrecting(true)} />)}
      </Sheet>
    </Page>
  )
}

function Row({ a, onClick }: { a: Account; onClick: () => void }) {
  const Icon = a.type === 'CASH' ? Wallet : Bank
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3.5 text-left row">
      <IconBadge icon={Icon} size="lg" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body font-semibold">{a.name}</span>
        <span className="ink-2 block text-small">
          {a.institution !== 'OTHER' ? a.institution : a.type === 'CASH' ? 'Cash' : 'Account'}
          {a.last4 ? ` •••• ${a.last4}` : ''}
        </span>
      </span>
      <span className="tabular text-body font-semibold">{money(a.balance)}</span>
    </button>
  )
}
