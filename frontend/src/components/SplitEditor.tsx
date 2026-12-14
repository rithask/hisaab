import { useQuery } from '@tanstack/react-query'
import { Users } from '@phosphor-icons/react'
import { useState } from 'react'
import { api, type Split, type Txn } from '../api'
import { splitParticipants } from '../people'
import { money } from '../format'
import { useMoneyMutation, usePeople } from '../hooks'
import { NOT_SHARED, outcomeOf, rememberShared, SharedPicker, type Shared } from './SharedPicker'
import { Button, Confirm, ErrorText, MoreRow, Sheet, TextButton } from './ui'

/**
 * Splitting a payment I made, after it's recorded: the same picker as when adding one, in a half sheet over the
 * payment, with "Paid by" left out (it came from my account). Leaving only me in it removes the split.
 */
export function SplitEditor({ txn }: { txn: Txn }) {
  const people = usePeople(true)
  const split = useQuery({ queryKey: ['split', txn.id], queryFn: () => api<Split>(`/transactions/${txn.id}/split`) })
  const [editing, setEditing] = useState(false)
  const [shared, setShared] = useState<Shared>(NOT_SHARED)

  // Each time it opens, it starts from the split as saved.
  const edit = () => (setShared(split.data ? sharedFrom(split.data) : NOT_SHARED), setEditing(true))

  const outcome = outcomeOf(txn.amount, shared)
  const save = useMoneyMutation('ledger',
    () =>
      api<Split>(`/transactions/${txn.id}/split`, {
        method: 'PUT',
        body:
          outcome.kind === 'split'
            ? { method: outcome.method, includeMe: outcome.includeMe, participants: outcome.participants }
            : { method: 'EQUAL', includeMe: true, participants: [] },
      }),
    () => (rememberShared(shared), setEditing(false)),
  )

  const s = split.data
  const has = (s?.shares.length ?? 0) > 0
  if (!s) return null
  const lent = has && s.myShare === 0
  const participants = splitParticipants(people.data ?? [], s.shares.map(share => share.personId))

  return (
    <>
      {has ? (
        <div className="rounded-box bg-surface-2 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-body font-semibold">{lent ? 'Money you lent' : 'Split with others'}</p>
              {lent && <p className="ink-2 text-caption">Not counted as your spending.</p>}
            </div>
            <TextButton className="text-label" onClick={edit}>
              Edit
            </TextButton>
          </div>
          <div className="mt-3 space-y-2 text-label">
            {s.shares.map((x) => (
              <div key={x.id} className="flex items-center justify-between">
                <span>{x.personName} owes</span>
                <span className="tabular font-semibold">{money(x.amount)}</span>
              </div>
            ))}
            <div className="ink-2 flex justify-between border-t border-line-strong pt-2">
              <span>My share</span>
              <span className="tabular">{money(s.myShare)}</span>
            </div>
          </div>
        </div>
      ) : (
        <MoreRow icon={Users} onClick={edit}>
          Split expense
        </MoreRow>
      )}
      <Sheet half open={editing} onClose={() => setEditing(false)} title={`Split ${money(txn.amount)}`}>
        <SharedPicker total={txn.amount} value={shared} onChange={setShared} people={participants} fixedPayer />
        <div className="space-y-3 pt-6">
          <ErrorText error={save.error} />
          {outcome.kind === 'none' && has ? (
            <Confirm ask="Remove everyone’s share?" yes="Remove" busy={save.isPending} onYes={() => save.mutate(undefined)}>
              {(ask) => <Button className="w-full" variant="secondary" onClick={ask}>Remove split</Button>}
            </Confirm>
          ) : (
            <Button className="w-full" onClick={() => save.mutate(undefined)} disabled={save.isPending || !!outcome.problem || outcome.kind === 'none'}>
              Save split
            </Button>
          )}
        </div>
      </Sheet>
    </>
  )
}

/** A saved split as the picker shows it; amounts as they came out, whichever way they were entered. */
function sharedFrom(s: Split): Shared {
  if (s.shares.length === 0) return NOT_SHARED
  return {
    payer: 'me',
    members: [...(s.myShare > 0 ? (['me'] as const) : []), ...s.shares.map((x) => x.personId)],
    custom: s.shares[0].method !== 'EQUAL',
    amounts: Object.fromEntries(s.shares.map((x) => [x.personId, String(x.amount)])),
  }
}
