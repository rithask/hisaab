import { Link } from 'react-router-dom'
import { SignOut } from '@phosphor-icons/react'
import { NavigationGroup } from '../components/NavigationGroup'
import { secondary, shown } from '../components/Layout'
import { useSettings, useSignOut } from '../hooks'
import { Avatar, Badge, PageHeader, Page } from '../components/ui'

export default function More() {
  const signOut = useSignOut()
  const { data: settings } = useSettings()
  const destinations = secondary.filter((item) => settings && shown(item, settings.features))
  return (
    <Page>
      <PageHeader title="More" action={<Link to="/settings" className="link tap font-semibold text-accent">Settings</Link>} />
      <Link to="/settings/general" className="row surface flex items-center gap-4 rounded-card p-4">
        <Avatar name={settings?.ownerName ?? 'Me'} size={56} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-title font-semibold">{settings?.ownerName ?? 'Set your name'}</p>
          <div className="mt-1">{settings?.mail.configured ? <Badge tone="positive">Mailbox connected</Badge> : <Badge tone="attention">Mailbox not connected</Badge>}</div>
        </div>
      </Link>
      {['Money', 'Activity'].map((group) => (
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
