import { ArrowsLeftRight, Bank, ChartBar, ChartLineUp, DotsThreeCircle, FileText, GearSix, House, Plus, Repeat, Target, Users, type Icon as PhIcon } from '@phosphor-icons/react'
import { motion, useReducedMotion } from 'motion/react'
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useOutletContext, useLocation, useNavigationType } from 'react-router-dom'
import type { Feature } from '../api'
import { useSettings } from '../hooks'
import { useOnline } from '../pwa'
import { MOVE, QUICK } from '../motion'
import { AddTxnSheet } from './TxnSheet'
import { cx, IconButton, PageSkeleton } from './ui'

type Item = { to: string; label: string; icon: PhIcon; match: (p: string) => boolean; feature?: Feature }

const main: Item[] = [
  { to: '/', label: 'Home', icon: House, match: (p) => p === '/' },
  { to: '/transactions', label: 'Activity', icon: ArrowsLeftRight, match: (p) => p.startsWith('/transactions') },
  { to: '/people', label: 'Splits', icon: Users, match: (p) => p.startsWith('/people') },
]

/**
 * The rest, in the sidebar on wide screens and under the More tab on phones. Kept short on purpose: the other
 * pages are reached from where they belong (unusual payments from To review, net worth from Home's number,
 * categories and messages from Settings). Optional features hide when switched off.
 */
export const secondary: (Item & { group?: 'Money' | 'Activity' })[] = [
  { group: 'Money', to: '/accounts', label: 'Accounts & cards', icon: Bank, match: (p) => p.startsWith('/accounts') },
  { group: 'Money', to: '/invest', label: 'Investments', icon: ChartLineUp, match: (p) => p.startsWith('/invest') },
  { group: 'Money', to: '/budgets', label: 'Budgets', icon: Target, match: (p) => p.startsWith('/budgets'), feature: 'budgets' },
  { group: 'Activity', to: '/reports', label: 'Insights', icon: ChartBar, match: (p) => p.startsWith('/reports') },
  { group: 'Activity', to: '/repeating', label: 'Bills & subscriptions', icon: Repeat, match: (p) => ['/repeating', '/bills', '/subscriptions'].some((x) => p.startsWith(x)) },
  { group: 'Activity', to: '/statements', label: 'Statements', icon: FileText, match: (p) => p.startsWith('/statements') || p.startsWith('/import') },
  { to: '/settings', label: 'Settings', icon: GearSix, match: (p) => ['/settings', '/categories', '/inbox'].some((x) => p.startsWith(x)) },
]

/** The last tab on phones: the More page, and every page listed on it. */
const more: Item = { to: '/more', label: 'More', icon: DotsThreeCircle, match: (p) => p.startsWith('/more') || secondary.some((i) => i.match(p)) }
const tabs = [...main, more]

/** Whether a menu item's feature, if it has one, is switched on. */
export const shown = (i: (typeof secondary)[number], f: Partial<Record<Feature, boolean>> | undefined) => !i.feature || f?.[i.feature] !== false

/**
 * Phones: content on top, and floating over its bottom the tab bar (a capsule that only switches sections), as on
 * iPhone; on Home, Add sits in the Home and Activity headers.
 * Wide screens: a fixed sidebar with every section and Add, and the content in a readable column.
 */
export default function Layout() {
  const { pathname } = useLocation()
  const navigation = useNavigationType()
  const reducedMotion = useReducedMotion()
  usePageScroll(pathname, navigation)
  // The home-screen shortcut "Add transaction" opens /?add.
  const [adding, setAdding] = useState(() => new URLSearchParams(window.location.search).has('add'))
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('add')) window.history.replaceState(null, '', window.location.pathname)
  }, [])
  const online = useOnline()
  const add = () => setAdding(true)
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
      {/* Only a new destination mounts a new main. Filter changes keep the same content in place. */}
      <motion.main
        key={pathname}
        initial={navigation === 'PUSH' && !reducedMotion ? { opacity: 0.8 } : false}
        animate={{ opacity: 1 }}
        transition={QUICK}
        className={cx(
          'mx-auto min-w-0 w-full max-w-2xl px-4 pb-28 pt-[max(env(safe-area-inset-top),1rem)] sm:px-6 lg:px-10 lg:pb-12 lg:pt-10',
          ['/accounts', '/reports', '/repeating', '/invest', '/people', '/statements'].includes(pathname) || pathname.startsWith('/people/')
            ? 'lg:max-w-5xl' : 'lg:max-w-3xl xl:has-[[data-detail]]:max-w-5xl',
        )}
      >
        <Suspense fallback={<PageSkeleton />}>
          <Outlet context={add} />
        </Suspense>
      </motion.main>

      {/* Phones and tablets, floating just above the home indicator: tab bar */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 pb-[max(calc(env(safe-area-inset-bottom)_-_0.5rem),0.75rem)] lg:hidden">
        <div className="mx-auto max-w-2xl px-3 sm:px-5">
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

export function AddTransactionButton() {
  const add = useOutletContext<() => void>()
  return <IconButton className="lg:hidden" icon={Plus} variant="create" label="Add transaction" onClick={add} />
}

/** Keep list positions within this session. Changing a filter or opening a sheet stays on the same page. */
function usePageScroll(pathname: string, navigation: ReturnType<typeof useNavigationType>) {
  const positions = useRef(new Map<string, number>())
  const previousPage = useRef(pathname)
  useLayoutEffect(() => {
    if (previousPage.current !== pathname) {
      previousPage.current = pathname
      window.scrollTo(0, navigation === 'POP' ? positions.current.get(pathname) ?? 0 : 0)
    }
    const remember = () => positions.current.set(pathname, window.scrollY)
    window.addEventListener('scroll', remember, { passive: true })
    return () => window.removeEventListener('scroll', remember)
  }, [pathname, navigation])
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
