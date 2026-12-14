import { CaretRight, HandCoins, UserPlus, Users } from '@phosphor-icons/react'
import { showInBalances } from '../people'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, type Person } from '../api'
import {
  Avatar,
  HistoryButton,
  Button,
  Card,
  QueryError,
  Empty,
  ErrorText,
  Field,
  IconButton,
  Input,
  List,
  Meter,
  PageHeader,
  PageSkeleton,
  Section,
  Sheet,
  Page,
} from '../components/ui'
import { money } from '../format'
import { useExpansion, useMoneyMutation, usePeople } from '../hooks'

function BalanceGroup({ people, showDirection = false }: { people: Person[]; showDirection?: boolean }) {
  return (
    <List>
      {people.map((person) => {
        const amount = Math.abs(person.outstanding)
        // Only show repayment progress for one-way expenses. Offsets are explained in the history.
        const borrowed = person.outstanding > 0 ? person.owed : person.paidForMe
        const repaid = person.outstanding > 0 ? person.paid : person.paidBack
        const showProgress = amount > 0 && repaid > 0 && Math.abs(borrowed - repaid - amount) < 0.005
        return (
          <Link key={person.id} to={`/people/${person.id}`} className="row flex items-center gap-3 px-4 py-3">
            <Avatar name={person.name} size={44} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap justify-between gap-x-2">
                <span className="min-w-0 truncate font-medium">{person.name}</span>
                {amount > 0 && <strong className="tabular">{money(amount)}</strong>}
              </div>
              {showDirection && <p className="ink-2 text-small">{person.outstanding > 0 ? 'Owed to you' : 'You owe'}</p>}
              {showProgress && (
                <>
                  <Meter pct={(100 * repaid) / borrowed} className="mt-2" />
                  <p className="ink-2 mt-1 text-small">
                    {money(repaid)} repaid of {money(borrowed)}
                  </p>
                </>
              )}
            </div>
            <CaretRight className="ink-3 shrink-0" size={16} />
          </Link>
        )
      })}
    </List>
  )
}

export default function People({ compact = false }: { compact?: boolean }) {
  const people = usePeople(true)
  const [archivedOpen, setArchivedOpen] = useExpansion('archived')
  const archived = (people.data ?? []).filter(person => person.archived && !person.outstanding)
  const [settledOpen, setSettledOpen] = useExpansion('settled')
  const [adding, setAdding] = useState(false)
  const list = (people.data ?? []).filter(showInBalances).sort((a, b) => Math.abs(b.outstanding) - Math.abs(a.outstanding))
  const groups = [
    { label: 'You owe', people: list.filter((person) => person.outstanding < 0), tone: 'text-negative' },
    { label: 'Owed to you', people: list.filter((person) => person.outstanding > 0), tone: 'text-positive' },
  ]
  const outstanding = list.filter((person) => person.outstanding !== 0)
  const hasHistory = (person: Person) => person.owed || person.paidForMe || person.paid || person.paidBack
  const settled = list.filter((person) => !person.outstanding && hasHistory(person))
  const unused = list.filter((person) => !person.outstanding && !hasHistory(person))

  return (
    <Page>
      <PageHeader title="Splits" action={<IconButton icon={UserPlus} label="Add person" onClick={() => setAdding(true)} />} />
      <QueryError error={people.error} retry={() => people.refetch()} />
      {people.isLoading && <PageSkeleton />}
      {people.data &&
        (list.length === 0 && archived.length === 0 ? (
          <Empty icon={Users} title="No one here yet" action={<Button onClick={() => setAdding(true)}>Add a person</Button>}>
            Add someone to share expenses with.
          </Empty>
        ) : (
          <>
            <Card className="flex flex-wrap gap-4">
              {groups.map((group) => (
                <div key={group.label} className="min-w-fit flex-1">
                  <p className="ink-2 text-small">{group.label}</p>
                  <strong className={`tabular text-subheading ${group.tone}`}>
                    {money(group.people.reduce((sum, person) => sum + Math.abs(person.outstanding), 0))}
                  </strong>
                </div>
              ))}
            </Card>
            {outstanding.length > 0 && outstanding.length <= 4 ? (
              <Section title="Outstanding">
                <BalanceGroup people={outstanding} showDirection />
              </Section>
            ) : (
              <div className={compact ? undefined : 'grid grid-cols-1 gap-x-4 lg:grid-cols-2'}>
                {groups.map(
                  (group) =>
                    group.people.length > 0 && (
                      <Section key={group.label} title={group.label}>
                        <BalanceGroup people={group.people} />
                      </Section>
                    ),
                )}
              </div>
            )}
            {unused.length > 0 && (
              <Section title="No splits yet">
                <BalanceGroup people={unused} />
              </Section>
            )}
            {settled.length > 0 && (
              <>
                <HistoryButton label="Settled" count={settled.length} onClick={() => setSettledOpen(true)} />
                <Sheet view title="Settled" open={settledOpen} onClose={() => setSettledOpen(false)}>
                  <BalanceGroup people={settled} />
                </Sheet>
              </>
            )}
          </>
        ))}
      {archived.length > 0 && (
        <>
          <HistoryButton label="Archived" count={archived.length} onClick={() => setArchivedOpen(true)} />
          <Sheet view title="Archived" open={archivedOpen} onClose={() => setArchivedOpen(false)}>
            <BalanceGroup people={archived} />
          </Sheet>
        </>
      )}
      <PersonSheet open={adding} onClose={() => setAdding(false)} />
    </Page>
  )
}

type PersonLite = { id: number; name: string; upiName?: string; phone?: string }

export function PersonSheet({ open, onClose, person }: { open: boolean; onClose: () => void; person?: PersonLite }) {
  return (
    <Sheet open={open} onClose={onClose} title={person ? 'Edit person' : 'Add person'}>
      {open && <PersonForm onClose={onClose} person={person} />}
    </Sheet>
  )
}

function PersonForm({ onClose, person }: { onClose: () => void; person?: PersonLite }) {
  const [name, setName] = useState(person?.name ?? '')
  const [upiName, setUpiName] = useState(person?.upiName ?? '')
  const [phone, setPhone] = useState(person?.phone ?? '')
  const save = useMoneyMutation('ledger',
    () => api(person ? `/people/${person.id}` : '/people', { method: person ? 'PUT' : 'POST', body: { name, upiName, phone } }),
    onClose,
  )
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        save.mutate(undefined)
      }}
    >
      <div className="flex justify-center">
        <Avatar name={name || '?'} size={64} />
      </div>
      <Field label="Name">
        <Input required autoFocus value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Name in UPI alerts (optional)" hint="Used to auto-match their repayments, e.g. ARUN KUMAR S">
        <Input value={upiName} onChange={(e) => setUpiName(e.target.value)} />
      </Field>
      <Field label="Phone (optional)">
        <Input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </Field>
      <ErrorText error={save.error} />
      <Button type="submit" className="w-full" disabled={save.isPending}>
        <HandCoins size={17} /> Save
      </Button>
    </form>
  )
}
