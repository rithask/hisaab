import { ArrowsLeftRight, Bank, ChartBar, ChartLineUp, DotsThreeCircle, FileText, GearSix, House, Plus, Repeat, Target, Users, type Icon as PhIcon } from '@phosphor-icons/react'
import { motion } from 'motion/react'
import { Suspense, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import type { Feature } from '../api'
import { useSettings } from '../hooks'
import { useOnline } from '../pwa'
import { MOVE } from '../motion'
import { AddTxnSheet } from './TxnSheet'
import { cx, PageSkeleton } from './ui'

type Item = { to: string; label: string; icon: PhIcon; match: (p: string) => boolean; feature?: Feature }

const main: Item[] = [
  { to: '/', label: 'Home', icon: House, match: (p) => p === '/' },
  { to: '/transactions', label: 'Activity', icon: ArrowsLeftRight, match: (p) => p.startsWith('/transactions') },
  { to: '/people', label: 'Splits', icon: Users, match: (p) => p.startsWith('/people') },
]

/**
 * The rest, in the sidebar on wide screens and under the More tab on phones. Kept short on purpose: the other
 * pages are reached from where they belong (unusual payments from To check, net worth from Home's number,
 * categories and messages from Settings). Optional features hide when switched off.
 */
export const secondary: (Item & { hint: string })[] = [
  { to: '/invest', label: 'Investments', hint: 'Stocks and funds, value and returns', icon: ChartLineUp, match: (p) => p.startsWith('/invest') },
  { to: '/accounts', label: 'Accounts & cards', hint: 'Balances, limits, due dates', icon: Bank, match: (p) => p.startsWith('/accounts') },
  { to: '/reports', label: 'Insights', hint: 'Where money goes and comes from', icon: ChartBar, match: (p) => p.startsWith('/reports') },
  { to: '/repeating', label: 'Repeating', hint: 'Bills and subscriptions', icon: Repeat, match: (p) => ['/repeating', '/bills', '/subscriptions'].some((x) => p.startsWith(x)) },
  { to: '/budgets', label: 'Budgets', hint: 'Monthly limits per category', icon: Target, match: (p) => p.startsWith('/budgets'), feature: 'budgets' },
  { to: '/statements', label: 'Statements', hint: 'Import a statement PDF, saved ones', icon: FileText, match: (p) => p.startsWith('/statements') || p.startsWith('/import') },
  { to: '/settings', label: 'Settings', hint: 'Mail, categories, backups', icon: GearSix, match: (p) => ['/settings', '/categories', '/inbox'].some((x) => p.startsWith(x)) },
]

/** The last tab on phones: the More page, and every page listed on it. */
const more: Item = { to: '/more', label: 'More', icon: DotsThreeCircle, match: (p) => p.startsWith('/more') || secondary.some((i) => i.match(p)) }
const tabs = [...main, more]

/** Whether a menu item's feature, if it has one, is switched on. */
export const shown = (i: (typeof secondary)[number], f: Partial<Record<Feature, boolean>> | undefined) => !i.feature || f?.[i.feature] !== false

/**
 * Phones: content on top, and floating over its bottom the tab bar (a capsule that only switches sections), as on
 * iPhone; on Home, the round Add button floats above it.
 * Wide screens: a fixed sidebar with every section and Add, and the content in a readable column.
 */
export default function Layout() {
  const { pathname } = useLocation()
  // The home-screen shortcut "Add transaction" opens /?add.
  const [adding, setAdding] = useState(() => new URLSearchParams(window.location.search).has('add'))
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('add')) window.history.replaceState(null, '', window.location.pathname)
  }, [])
  const online = useOnline()
  const add = () => setAdding(true)
  // On phones Add is offered on Home only, and steps aside while the page is being scrolled down.
  const scrollingDown = useScrollingDown(pathname)
  const offerAdd = pathname === '/' && !scrollingDown
  const settings = useSettings()
  const rest = secondary.filter((i) => settings.data && shown(i, settings.data.features))

  return (
    <div className="min-h-dvh lg:flex">
      {/* Sidebar (wide screens) */}
      <aside className="no-scrollbar sticky top-0 hidden h-dvh w-64 shrink-0 flex-col overflow-y-auto border-r border-line bg-surface px-4 py-6 lg:flex [&>*]:shrink-0">
        <p className="px-3 text-title font-bold tracking-tight">Hisaab</p>
        <button onClick={add} className="pressable accent-fill mt-6 flex h-11 items-center justify-center gap-2 rounded-full text-body font-semibold">
          <Plus size={18} weight="bold" /> Add transaction
        </button>
        <nav aria-label="Main" className="mt-6 space-y-0.5">
          {main.map((i) => (
            <SideLink key={i.to} item={i} on={i.match(pathname)} />
          ))}
        </nav>
        <div className="my-4 border-t border-line" />
        <nav aria-label="More" className="space-y-0.5">
          {rest.map((i) => (
            <SideLink key={i.to} item={i} on={i.match(pathname)} />
          ))}
        </nav>
      </aside>

      {!online && (
        <div role="status" className="pointer-events-none fixed inset-x-0 top-[max(env(safe-area-inset-top),0.5rem)] z-[60] flex justify-center">
          <span className="rounded-full bg-ink px-3 py-1.5 text-caption font-medium text-bg shadow-[var(--shadow-float)]">
            Offline · saved data only. Reconnect to edit.
          </span>
        </div>
      )}
      {/* Each page mounts fresh and plays its own short fade (see <Page>). */}
      <main key={pathname} className="mx-auto w-full max-w-2xl px-4 pb-28 pt-[max(env(safe-area-inset-top),1rem)] sm:px-6 lg:max-w-3xl lg:px-10 lg:pb-12 lg:pt-10">
        <Suspense fallback={<PageSkeleton />}>
          <Outlet />
        </Suspense>
      </main>

      {/* Phones and tablets, floating just above the home indicator: Add (on Home) over the tab bar */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 pb-[max(calc(env(safe-area-inset-bottom)_-_0.5rem),0.75rem)] lg:hidden">
        <div className="mx-auto max-w-2xl px-3 sm:px-5">
          {/* the screen's main action, in solid blue so it stands out from the glass bar in either theme */}
          <div inert={!offerAdd} className={cx('mb-3 flex justify-end transition-[opacity,transform] duration-base ease-standard', !offerAdd && 'translate-y-4 scale-90 opacity-0')}>
            <button onClick={add} aria-label="Add transaction" className={cx('pressable accent-solid flex h-14 w-14 items-center justify-center rounded-full shadow-[var(--shadow-float)]', offerAdd && 'pointer-events-auto')}>
              <Plus size={26} weight="bold" />
            </button>
          </div>
          <nav aria-label="Main" className="glass pointer-events-auto flex h-16 rounded-full border border-line p-1 shadow-[var(--shadow-float)]">
            {tabs.map((i) => (
              <TabLink key={i.to} item={i} on={i.match(pathname)} />
            ))}
          </nav>
        </div>
      </div>

      <AddTxnSheet open={adding} onClose={() => setAdding(false)} />
    </div>
  )
}

/**
 * Whether the page is being scrolled down: from a downward scroll away from the top until any scroll up.
 * Starts over on each page.
 */
function useScrollingDown(page: string) {
  const [down, setDown] = useState(false)
  useEffect(() => {
    setDown(false)
    let last = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      if (Math.abs(y - last) < 8) return // a finger's jitter isn't a direction
      setDown(y > last && y > 80)
      last = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [page])
  return down
}

/** A section in the tab bar: a pill marks the one you're in, and glides to the next one you open. */
function TabLink({ item: { to, label, icon: Icon }, on }: { item: Item; on: boolean }) {
  return (
    <NavLink to={to} className={cx('relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full transition-[color,opacity] duration-quick active:opacity-60', on ? 'text-ink' : 'text-ink-2 hover:text-ink')}>
      {on && <motion.span layoutId="tab-pill" transition={MOVE} className="absolute inset-0 rounded-full bg-press" />}
      <Icon size={26} weight={on ? 'fill' : 'regular'} className="relative" />
      <span className="relative text-caption font-medium">{label}</span>
    </NavLink>
  )
}

function SideLink({ item: { to, label, icon: Icon }, on }: { item: Item; on: boolean }) {
  return (
    <NavLink
      to={to}
      className={cx('flex h-10 items-center gap-3 rounded-field px-3 text-body transition-colors duration-quick', on ? 'bg-press font-semibold text-ink' : 'text-ink-2 hover:bg-hover hover:text-ink active:bg-press')}
    >
      <Icon size={20} weight={on ? 'fill' : 'regular'} />
      {label}
    </NavLink>
  )
}
