import { ArrowsClockwise } from '@phosphor-icons/react'
import { api } from '../api'
import { plural } from '../format'
import { useMoneyMutation } from '../hooks'
import { Button, ErrorText } from './ui'

export function SyncMail() {
  const sync = useMoneyMutation('bulk', () => api<{ fetched: number; error?: string }>('/mail/sync', { method: 'POST' }))
  return (
    <>
      <Button variant="secondary" size="sm" disabled={sync.isPending} onClick={() => sync.mutate(undefined)}>
        <ArrowsClockwise size={16} /> {sync.isPending ? 'Syncing…' : 'Sync mail'}
      </Button>
      {sync.data && (
        <p role="status" className={sync.data.error ? 'text-small text-negative' : 'ink-2 text-small'}>
          {sync.data.error || plural(sync.data.fetched, 'new message')}
        </p>
      )}
      <ErrorText error={sync.error} />
    </>
  )
}
