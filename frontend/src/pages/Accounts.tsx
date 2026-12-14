import { useQuery } from '@tanstack/react-query'
import { Bank, Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { api, type Account } from '../api'
import AccountForm from '../components/AccountForm'
import { BalanceForm } from '../components/BalanceForm'
import { CardPaymentForm } from '../components/CardPaymentForm'
import { TxnDetail } from '../components/TxnDetail'
import { StatementForm } from '../components/StatementForm'
import { AccountDetails, BillHistory, type AccountScreen } from '../components/AccountDetails'
import { AccountRow } from '../components/AccountRow'
import { cx, HistoryButton, Empty, ErrorText, IconButton, List, PageHeader, PageSkeleton, Sheet, Page, MORE } from '../components/ui'
import { moneyAuto } from '../format'

type Selection = { id: number; screen: AccountScreen } | 'new' | null

export default function Accounts() {
  const list = useQuery({ queryKey: ['accounts', 'all'], queryFn: () => api<Account[]>('/accounts?includeArchived=true') })
  const [archivedOpen, setArchivedOpen] = useState(false)
  const [selection, setSelection] = useState<Selection>(null)
  const showDetails = (id: number) => setSelection({ id, screen: 'details' })
  const close = () => setSelection(null)
  if (!list.data && list.error)
    return (
      <Page>
        <ErrorText error={list.error} />
      </Page>
    )
  if (!list.data) return <PageSkeleton />
  const selected = selection && selection !== 'new' ? list.data.find((account) => account.id === selection.id) : undefined
  const screen = selection && selection !== 'new' ? selection.screen : undefined
  const cancel = () => (selected && screen !== 'details' ? showDetails(selected.id) : close())
  const transaction = typeof screen === 'object' ? screen : undefined
  const titles = {
    details: selected?.archived ? 'Archived account' : 'Account details',
    edit: 'Edit account',
    payment: 'Record payment',
    statement: 'Edit bill',
    history: 'Bill history',
    adjust: selected?.card ? 'Adjust outstanding' : 'Adjust balance',
  }
  const active = list.data.filter((a) => !a.archived)
  const cards = active.filter((a) => a.type === 'CREDIT_CARD')
  const banks = active.filter((a) => a.type !== 'CREDIT_CARD')
  const archived = list.data.filter((a) => a.archived)
  const hasBothGroups = banks.length > 0 && cards.length > 0

  return (
    <Page className={hasBothGroups ? undefined : 'mx-auto max-w-2xl'}>
      <PageHeader back={MORE} title="Accounts & cards" action={<IconButton icon={Plus} label="Add account" onClick={() => setSelection('new')} />} />
      {active.length === 0 && (
        <Empty icon={Bank} title="No active accounts">
          Add your bank accounts and cards to start tracking.
        </Empty>
      )}

      <div className={cx('grid gap-6', hasBothGroups && 'lg:grid-cols-2')}>
        {banks.length > 0 && <AccountGroup accounts={banks} onOpen={showDetails} />}
        {cards.length > 0 && <AccountGroup cards accounts={cards} onOpen={showDetails} />}
      </div>
      {archived.length > 0 && (
        <>
          <HistoryButton label="Archived accounts" count={archived.length} onClick={() => setArchivedOpen(true)} />
          <Sheet view title="Archived accounts" open={archivedOpen} onClose={() => setArchivedOpen(false)}>
            <List>
              {archived.map((account) => (
                <AccountRow
                  key={account.id}
                  account={account}
                  onOpen={() => {
                    setArchivedOpen(false)
                    showDetails(account.id)
                  }}
                />
              ))}
            </List>
          </Sheet>
        </>
      )}

      <Sheet
        open={selection === 'new' || !!selected}
        view={screen === 'details' || screen === 'history' || !!transaction}
        onClose={cancel}
        title={typeof screen === 'string' ? titles[screen] : transaction ? 'Transaction' : 'Add account'}
      >
        {transaction && <TxnDetail txn={transaction} onClose={cancel} />}
        {selection === 'new' && <AccountForm onDone={close} />}
        {selected && screen === 'details' && <AccountDetails account={selected} onSelect={(screen) => setSelection({ id: selected.id, screen })} />}
        {selected?.card && screen === 'payment' && <CardPaymentForm account={selected} done={cancel} />}
        {selected?.card && screen === 'history' && <BillHistory account={selected} />}
        {selected?.card && screen === 'statement' && <StatementForm account={selected} done={cancel} />}
        {selected && screen === 'edit' && <AccountForm account={selected} onDone={close} />}
        {selected && screen === 'adjust' && <BalanceForm account={selected} onDone={cancel} />}
      </Sheet>
    </Page>
  )
}

function AccountGroup({ cards = false, accounts, onOpen }: { cards?: boolean; accounts: Account[]; onOpen: (id: number) => void }) {
  const total = accounts.reduce((sum, account) => sum + Math.round(account.balance * 100), 0) / 100
  const credit = cards && total < 0
  return (
    <section className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center lg:min-h-11 justify-between gap-x-2 px-1">
        <h2 className="text-body font-semibold">{cards ? 'Credit cards' : 'Bank & cash'}</h2>
        <span className="min-w-0 text-right tabular font-semibold wrap-anywhere">
          {moneyAuto(credit ? -total : total)}
          {cards && <span className="ink-2 block text-caption font-normal">{credit ? 'Net credit' : 'Outstanding'}</span>}
        </span>
      </div>
      <List>
        {accounts.map((account) => (
          <AccountRow key={account.id} account={account} onOpen={() => onOpen(account.id)} />
        ))}
      </List>
    </section>
  )
}
