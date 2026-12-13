import { NavigationGroup } from '../components/NavigationGroup'
import { useQuery } from '@tanstack/react-query'
import { Database, Envelope, GraduationCap, LockSimple, SlidersHorizontal, Tag, ToggleRight, Tray, type Icon as PhIcon } from '@phosphor-icons/react'
import { type ReactNode } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { api, type BackupStatus } from '../api'
import { Badge, cx, PageHeader, Page, MORE } from '../components/ui'
import { useSettings } from '../hooks'
import { GeneralSection } from './settings/General'
import { FeaturesCard } from './settings/Features'
import { MailSection } from './settings/Mail'
import { LearnedCard } from './settings/Learned'
import { SecuritySection } from './settings/Security'
import { DataSection, backupFailing } from './settings/Data'

type SectionKey = 'general' | 'features' | 'mail' | 'teaching' | 'security' | 'data'

const SECTIONS: { key: SectionKey; group: string; label: string; icon: PhIcon }[] = [
  { key: 'general', group: 'App', label: 'General', icon: SlidersHorizontal },
  { key: 'features', group: 'App', label: 'Features', icon: ToggleRight },
  { key: 'mail', group: 'Automation', label: 'Mail & SMS', icon: Envelope },
  { key: 'teaching', group: 'Automation', label: 'Learned rules', icon: GraduationCap },
  { key: 'security', group: 'Data & security', label: 'Security', icon: LockSimple },
  { key: 'data', group: 'Data & security', label: 'Import & backups', icon: Database },
]

/** Pages of their own that belong with the settings, listed with automation. */
const PAGES: { to: string; label: string; icon: PhIcon }[] = [
  { to: '/categories', label: 'Categories & rules', icon: Tag },
  { to: '/inbox', label: 'Messages', icon: Tray },
]

/**
 * Settings is a menu of sections. On phones the menu and each section are separate pages
 * (/settings, /settings/mail, …); on wide screens the menu stays on the left and the section shows beside it.
 */
export default function Settings() {
  const { section } = useParams()
  const current = SECTIONS.find((x) => x.key === section)
  if (section && !current) return <Navigate to="/settings" replace />
  const shown = current ?? SECTIONS[0]
  return (
    <Page key={section ?? ''}>
      <div className="lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className={cx(section && 'hidden lg:block')}>
          <PageHeader back={MORE} title="Settings" />
          <SectionMenu active={shown.key} />
          <AppVersion />
        </div>
        <div className={cx(!section && 'hidden lg:block', '[&>section:first-child]:mt-0')}>
          <PageHeader back={{ to: '/settings', label: 'Settings' }} title={shown.label} />
          {shown.key === 'general' && <GeneralSection />}
          {shown.key === 'features' && <FeaturesCard />}
          {shown.key === 'mail' && <MailSection />}
          {shown.key === 'teaching' && <LearnedCard />}
          {shown.key === 'security' && <SecuritySection />}
          {shown.key === 'data' && <DataSection />}
        </div>
      </div>
    </Page>
  )
}

/** The list of sections, with a badge where something needs attention (mailbox not set up, backups failing). */
function SectionMenu({ active }: { active: SectionKey }) {
  const s = useSettings()
  const backupsOn = s.data?.features?.backups !== false
  const backups = useQuery({ queryKey: ['backups'], queryFn: () => api<BackupStatus>('/backups'), enabled: !!s.data && backupsOn })
  const b = backups.data
  const badge: Partial<Record<SectionKey, ReactNode>> = {
    mail: s.data && !s.data.mail.configured ? <Badge tone="attention">not set up</Badge> : null,
    data: b && backupFailing(b) ? <Badge tone="negative">failing</Badge> : null,
  }
  const sections = SECTIONS.map(({ key, label, icon, group }) => ({
    to: `/settings/${key}`, group, label, icon, status: badge[key],
  }))
  const inGroup = (group: string) => sections.filter((item) => item.group === group)
  const currentPath = `/settings/${active}`
  return (
    <>
      <NavigationGroup title="App" items={inGroup('App')} active={currentPath} />
      <NavigationGroup title="Automation" items={[...inGroup('Automation'), ...PAGES]} active={currentPath} />
      <NavigationGroup title="Data & security" items={inGroup('Data & security')} active={currentPath} />
    </>
  )
}

function AppVersion() {
  const h = useQuery({ queryKey: ['health'], queryFn: () => api<{ version?: string }>('/health'), staleTime: Infinity })
  return <p className="ink-3 mt-8 text-center text-caption">Hisaab {h.data?.version ?? ''}</p>
}
