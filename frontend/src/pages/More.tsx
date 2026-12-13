import { useQuery } from '@tanstack/react-query'
import { SignOut } from '@phosphor-icons/react'
import { NavigationGroup } from '../components/NavigationGroup'
import { api, type Settings as S } from '../api'
import { secondary, shown } from '../components/Layout'
import { useSignOut } from '../hooks'
import { Avatar, Badge, PageHeader, Page } from '../components/ui'

export default function More() {
  const signOut = useSignOut()
  const s = useQuery({ queryKey: ['settings'], queryFn: () => api<S>('/settings') })
  const destinations = secondary.filter((item) => s.data && shown(item, s.data.features))
  return (
    <Page>
      <PageHeader title="More" />
      <div className="surface flex items-center gap-4 rounded-card p-4">
        <Avatar name={s.data?.ownerName ?? 'Me'} size={56} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-title font-semibold">{s.data?.ownerName ?? 'Set your name'}</p>
          <div className="mt-1">{s.data?.mail.configured ? <Badge tone="positive">Mailbox connected</Badge> : <Badge tone="attention">Mailbox not connected</Badge>}</div>
        </div>
      </div>
      {['Money', 'Activity', 'App'].map((group) => (
        <NavigationGroup key={group} title={group} items={destinations.filter((item) => item.group === group)} />
      ))}
      <button
        className="pressable surface mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-card text-body font-semibold text-negative"
        onClick={signOut}
      >
        <SignOut size={17} /> Sign out
      </button>
    </Page>
  )
}
