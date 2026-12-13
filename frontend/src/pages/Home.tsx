import { useQuery } from '@tanstack/react-query'
import { CaretRight, Sparkle } from '@phosphor-icons/react'
import { useState } from 'react'
import { AddTransactionButton } from '../components/Layout'
import { Link, useNavigate } from 'react-router-dom'
import { api, qs, type Dashboard, type Page as Paged, type Settings, type Txn } from '../api'
import ToCheck from '../components/ToCheck'
import TxnRow from '../components/TxnRow'
import TxnSheet from '../components/TxnSheet'
import { BigMoney, Button, Card, cx, List, Page, PageSkeleton, QueryError, Section } from '../components/ui'
import { money, money0, monthKey } from '../format'

/**
 * Home answers "am I okay?", top to bottom: what I have (cash after card dues), what needs me (one card at a time),
 * what happened lately. Spending, net worth, bills, budgets and accounts are a tap away, not on Home.
 */
export default function Home() {
  const month = monthKey()
  const dash = useQuery({ queryKey: ['dashboard', month], queryFn: () => api<Dashboard>('/dashboard' + qs({ month })) })
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api<Settings>('/settings') })
  const recent = useQuery({ queryKey: ['transactions', 'recent'], queryFn: () => api<Paged<Txn>>('/transactions' + qs({ size: 6 })) })
  const [open, setOpen] = useState<Txn | null>(null)
  const nav = useNavigate()

  if (dash.error && !dash.data) return <QueryError error={dash.error} retry={() => dash.refetch()} />
  if (!dash.data) return <PageSkeleton />
  const d = dash.data
  const t = d.totals
  const showInvest = settings.data?.showInvestmentsOnHome ?? true

  const header = (
    <div className="flex items-center justify-between">
      <h1 className="pt-1 text-heading font-bold tracking-[-0.02em]">Home</h1>
      <AddTransactionButton />
    </div>
  )

  if (d.accounts.length === 0) {
    return (
      <Page>
        {header}
        <Card className="mt-6 p-6">
          <p className="text-subheading font-semibold">Let's set you up</p>
          <p className="ink-2 mt-1.5 text-body leading-relaxed">
            Add your bank accounts and cards with today's balances. Bank alerts keep them up to date from then on.
          </p>
          <Button className="mt-5 w-full" onClick={() => nav('/setup')}>
            Start setup
          </Button>
        </Card>
      </Page>
    )
  }

  const netCash = t.cash - t.cardOutstanding
  // Settings → General: investments can be left out of Home's net worth (they stay under Investments).
  const worth = showInvest ? t.netWorth : t.netWorth - t.investments

  return (
    <Page>
      {header}

      {/* The one number: account balances less all card outstanding. */}
      <section className="mt-5">
        <Link to="/accounts" className="block transition-opacity duration-quick active:opacity-60">
          <p className="ink-2 flex items-center gap-1 text-body">
            {t.cardOutstanding ? 'Accounts minus cards' : 'Account balance'} <CaretRight size={13} className="ink-3" />
          </p>
          <BigMoney value={netCash} className={cx('mt-0.5 block text-display-sm leading-tight', netCash < 0 && 'text-negative')} />
          {t.cardOutstanding !== 0 && (
            <dl className="ink-2 mt-2 space-y-1 text-label tabular">
              <div className="flex flex-wrap justify-between gap-x-2">
                <dt>Accounts</dt>
                <dd>{money(t.cash)}</dd>
              </div>
              <div className="flex flex-wrap justify-between gap-x-2">
                <dt>{t.cardOutstanding > 0 ? 'Card outstanding' : 'Card credit'}</dt>
                <dd>{money(Math.abs(t.cardOutstanding))}</dd>
              </div>
            </dl>
          )}
        </Link>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-label">
          <Link to="/reports" className="link tap flex flex-wrap items-center gap-1">
            <span className="ink-2">Spent this month</span> <span className="tabular font-semibold">{money0(d.month.expense)}</span>
            <CaretRight size={12} className="ink-3" />
          </Link>
          <Link to="/networth" className="link tap flex flex-wrap items-center gap-1">
            <span className="ink-2">{showInvest ? 'Net worth' : 'Excluding investments'}</span> <span className="tabular font-semibold">{money0(worth)}</span>
            <CaretRight size={12} className="ink-3" />
          </Link>
        </div>
      </section>

      <QueryError error={dash.error} retry={() => dash.refetch()} />
      <ToCheck d={d} />

      <Section title="Recent" action={<More to="/transactions">See all</More>}>
        <QueryError error={recent.error} retry={() => recent.refetch()} />
        <List>
          {(recent.data?.items ?? []).map((tx) => (
            <TxnRow key={tx.id} t={tx} onClick={() => setOpen(tx)} />
          ))}
          {recent.data?.items.length === 0 && <p className="ink-2 p-6 text-center text-label">No transactions yet. They appear as bank alerts arrive.</p>}
        </List>
      </Section>

      {/* Year in review comes to Home at the turn of the year, instead of living in the menu. */}
      {(month.endsWith('-12') || month.endsWith('-01')) && (
        <Link
          to={`/review?year=${month.endsWith('-01') ? Number(month.slice(0, 4)) - 1 : Number(month.slice(0, 4))}`}
          className="pressable surface mt-4 flex items-center gap-3 rounded-card p-4"
        >
          <Sparkle size={22} weight="fill" className="text-accent" />
          <span className="min-w-0 flex-1 text-body font-medium">
            Your {month.endsWith('-01') ? Number(month.slice(0, 4)) - 1 : Number(month.slice(0, 4))} in review
          </span>
          <CaretRight size={16} className="ink-3" />
        </Link>
      )}

      <TxnSheet txn={open} onClose={() => setOpen(null)} />
    </Page>
  )
}

function More({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} className="link flex items-center gap-0.5 text-label text-accent">
      {children}
      <CaretRight size={12} weight="bold" />
    </Link>
  )
}
