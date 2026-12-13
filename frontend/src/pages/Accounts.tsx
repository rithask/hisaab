import { useQuery } from '@tanstack/react-query'
import { Bank, Plus, Wallet } from '@phosphor-icons/react'
import { useState } from 'react'
import { api, type Account } from '../api'
import AccountForm, { BalanceForm } from '../components/AccountForm'
import { CardPaymentForm } from '../components/CardPaymentForm'
import { StatementForm } from '../components/StatementForm'
import { AccountDetails, type AccountScreen } from '../components/AccountDetails'
import BankCard from '../components/BankCard'
import { Empty, ErrorText, IconButton, List, PageHeader, PageSkeleton, Section, Sheet, Page, IconBadge, MORE } from '../components/ui'
import { money } from '../format'


type Selection = { id: number; screen: AccountScreen } | 'new' | null

export default function Accounts() {
  const list = useQuery({ queryKey: ['accounts', 'all'], queryFn: () => api<Account[]>('/accounts?includeArchived=true') })
  const [selection, setSelection] = useState<Selection>(null)
  const showDetails = (id: number) => setSelection({ id, screen: 'details' })
  const close = () => setSelection(null)
  if (!list.data && list.error) return <Page><ErrorText error={list.error} /></Page>
  if (!list.data) return <PageSkeleton />
  const selected = selection && selection !== 'new' ? list.data.find((account) => account.id === selection.id) : undefined
  const screen = selection && selection !== 'new' ? selection.screen : undefined
  const cancel = () => selected && screen !== 'details' ? showDetails(selected.id) : close()
  const titles = {
    details: selected?.archived ? 'Archived account' : 'Account details',
    edit: 'Edit account',
    payment: 'Record payment',
    statement: 'Edit bill',
    adjust: selected?.card ? 'Adjust outstanding' : 'Adjust balance',
  }
  const active = list.data.filter((a) => !a.archived)
  const cards = active.filter((a) => a.type === 'CREDIT_CARD')
  const banks = active.filter((a) => a.type !== 'CREDIT_CARD')
  const archived = list.data.filter((a) => a.archived)

  return (
    <Page>
      <PageHeader back={MORE} title="Accounts & cards" action={<IconButton icon={Plus} label="Add account" onClick={() => setSelection('new')} />} />
      {active.length === 0 && <Empty icon={Bank} title="No accounts yet">Add your bank accounts and cards to start tracking.</Empty>}

      {cards.length > 0 && (
        <Section title="Credit cards" className="mt-0">
          <div className="space-y-4">
            {cards.map((a) => (
              <BankCard key={a.id} a={a} className="w-full" onClick={() => showDetails(a.id)} />
            ))}
          </div>
        </Section>
      )}

      {banks.length > 0 && (
        <Section title="Bank & cash">
          <List>
            {banks.map((a) => (
              <Row key={a.id} a={a} onClick={() => showDetails(a.id)} />
            ))}
          </List>
        </Section>
      )}

      {archived.length > 0 && (
        <Section title="Archived">
          <List className="opacity-60">
            {archived.map((a) => (
              <Row key={a.id} a={a} onClick={() => showDetails(a.id)} />
            ))}
          </List>
        </Section>
      )}

      <Sheet open={selection === 'new' || !!selected} view={screen === 'details'} onClose={cancel}
        title={screen ? titles[screen] : 'Add account'}>
        {selection === 'new' && <AccountForm onDone={close} />}
        {selected && screen === 'details' && (
          <AccountDetails account={selected} onSelect={(screen) => setSelection({ id: selected.id, screen })} />
        )}
        {selected?.card && screen === 'payment' && <CardPaymentForm account={selected} done={cancel} />}
        {selected?.card && screen === 'statement' && <StatementForm account={selected} done={cancel} />}
        {selected && screen === 'edit' && <AccountForm account={selected} onDone={close} />}
        {selected && screen === 'adjust' && <BalanceForm account={selected} onDone={cancel} />}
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
