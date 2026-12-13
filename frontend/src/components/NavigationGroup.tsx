import type { ReactNode } from 'react'
import { CaretRight, type Icon } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { IconBadge, List, Section } from './ui'

type Destination = { to: string; label: string; icon: Icon; status?: ReactNode }

export function NavigationGroup({ title, items, active }: { title: string; items: Destination[]; active?: string }) {
  return (
    <Section title={title}>
      <List>
        {items.map(({ to, label, icon, status }) => (
          <Link key={to} to={to} aria-current={to === active ? 'page' : undefined}
            className="row flex items-center gap-3 px-4 py-3 lg:aria-[current=page]:bg-surface-2">
            <IconBadge icon={icon} />
            <span className="min-w-0 flex-1 text-body font-medium">{label}</span>
            {status}
            <CaretRight size={16} className="ink-3 shrink-0" />
          </Link>
        ))}
      </List>
    </Section>
  )
}
