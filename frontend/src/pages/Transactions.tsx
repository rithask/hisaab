import { AddTransactionButton } from '../components/Layout'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Receipt, Sliders, X } from '@phosphor-icons/react'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api, qs, type ActivityPage, type Txn } from '../api'
import TxnRow from '../components/TxnRow'
import { TxnDetail } from '../components/TxnDetail'
import { ActivityFilters, byText } from '../components/ActivityFilters'
import { DetailPanel } from '../components/DetailPanel'
import { accountOptions } from '../components/options'
import { Button, QueryError, Chip, SearchField, Dropdown, Empty, List, Sheet, Skeleton, Page } from '../components/ui'
import { dateLabel, dayKey, money, zonedInstant } from '../format'
import { useAccounts, useCategories } from '../hooks'
import { highlightChange } from '../motion'
import { activityRanges, addDays } from '../period'

const ActivityRow = memo(function ActivityRow({ txn, showDate, onOpen }: { txn: Txn; showDate: boolean; onOpen: (txn: Txn) => void }) {
  return <TxnRow t={txn} onClick={() => onOpen(txn)} showDate={showDate} />
})

/** Compare first pages only, so changing filters or loading older rows never signals a new entry. */
function useNewTransactionHighlight(filter: string, page?: ActivityPage) {
  const results = useRef<HTMLDivElement>(null)
  const previous = useRef<{ filter: string; page: ActivityPage } | null>(null)
  useEffect(() => {
    const before = previous.current
    previous.current = page ? { filter, page } : null
    if (!page || before?.filter !== filter || before.page.total == null || page.total !== before.page.total + 1) return
    const existing = new Set(before.page.items.map(item => item.id))
    const added = page.items.filter(item => !existing.has(item.id))
    if (added.length === 1 && results.current) {
      return highlightChange(results.current.querySelector(`[data-transaction-id="${added[0].id}"]`))
    }
  }, [filter, page])
  return results
}

export default function Transactions() {
  const [params, setParams] = useSearchParams()
  const accounts = useAccounts()
  const categories = useCategories()
  const [search, setSearch] = useState(params.get('q') ?? '')
  const [open, setOpen] = useState<Txn | null>(null)

  const filters = {
    merchant: params.get('merchant') ?? undefined,
    personal: params.get('personal') ?? undefined,
    accountId: params.get('accountId') ?? undefined,
    categoryId: params.get('categoryId') ?? undefined,
    uncategorized: params.get('uncategorized') ?? undefined,
    direction: params.get('direction') ?? undefined,
    includeTransfers: params.get('includeTransfers') === 'true',
    tag: params.get('tag') ?? undefined,
    q: params.get('q') ?? undefined,
    // Dates are yyyy-mm-dd in the app's time zone, "to" inclusive.
    from: params.get('from') ? zonedInstant(params.get('from')!).toISOString() : undefined,
    to: params.get('to') ? zonedInstant(addDays(params.get('to')!, 1)).toISOString() : undefined,
    minAmount: params.get('min') ?? undefined,
    maxAmount: params.get('max') ?? undefined,
    sort: params.get('sort') ?? undefined,
  }
  const [filtering, setFiltering] = useState(false)
  const setMany = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) value ? next.set(key, value) : next.delete(key)
    setOpen(null)
    setParams(next, { replace: true })
  }
  const ranges = activityRanges()
  const active = describe(params, accounts.data ?? [], categories.data ?? [])
  const set = (key: string, value: string | undefined) => setMany({ [key]: value })

  useEffect(() => {
    if ((params.get('q') ?? '') === search.trim()) return
    const timer = window.setTimeout(() => {
      const next = new URLSearchParams(params)
      if (search.trim()) next.set('q', search.trim())
      else next.delete('q')
      setOpen(null)
      setParams(next, { replace: true })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [search, params, setParams])

  const list = useInfiniteQuery({
    queryKey: ['transactions', filters],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => {
      const path = pageParam === 0 ? '/transactions' : '/transactions/slice'
      return api<ActivityPage>(path + qs({ ...filters, summarize: pageParam === 0, page: pageParam, size: 50 }), { signal })
    },
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
  })

  const summary = list.data?.pages[0]
  const results = useNewTransactionHighlight(params.toString(), summary)
  const groups = useMemo(() => {
    const items = list.data?.pages.flatMap((p) => p.items) ?? []
    const groups: { key: string; label: string; items: Txn[]; out: number }[] = []
    // Sorted by amount, days are mixed: one flat list (rows show their date) instead of a header per row.
    const byAmount = filters.sort === 'largest' || filters.sort === 'smallest'
    for (const transaction of items) {
      const key = byAmount ? 'all' : dayKey(transaction.occurredAt)
      let group = groups.at(-1)
      if (!group || group.key !== key) {
        group = {
          key,
          label: byAmount ? (filters.sort === 'largest' ? 'Largest first' : 'Smallest first') : dateLabel(transaction.occurredAt),
          items: [],
          out: summary?.dailyExpense?.[key] ?? 0,
        }
        groups.push(group)
      }
      group.items.push(transaction)
    }
    return groups
  }, [list.data, filters.sort, summary])

  const account = accounts.data?.find((a) => String(a.id) === filters.accountId)
  const date = active.find((filter) => filter.keys.includes('from'))
  const additional = active.filter((filter) => !['from', 'accountId', 'includeTransfers'].includes(filter.keys[0]))
  const total = list.data?.pages[0].total

  return (
    <Page>
      <div className="group grid grid-cols-1 gap-x-6 xl:has-[[data-detail]]:grid-cols-2">
        <div className="min-w-0">
          <div className="mb-3 pt-2">
            <div className="flex items-center justify-between gap-2">
              <h1 className="min-w-0 break-words text-heading font-bold leading-tight tracking-[-0.02em]">{account ? account.name : 'Activity'}</h1>
              <AddTransactionButton />
            </div>
            {list.isLoading && (
              <div aria-hidden="true">
                <Skeleton className="mt-1.5 h-5 w-32" />
                <Skeleton className="mt-3 h-11 w-60 max-w-full" />
              </div>
            )}
            {total != null && (
              <p className="ink-2 mt-1.5 text-label">
                {total} transaction{total === 1 ? '' : 's'}
              </p>
            )}
            {summary?.expense != null && summary.income != null && total !== 0 && (
              <div className="mt-3 flex flex-wrap gap-x-8 gap-y-1 tabular">
                <div>
                  <p className="ink-2 text-small">Spent</p>
                  <strong>{money(summary.expense)}</strong>
                </div>
                <div>
                  <p className="ink-2 text-small">Received</p>
                  <strong className="text-positive">{money(summary.income)}</strong>
                </div>
              </div>
            )}
          </div>

          {/* Keep search reachable without pinning a long list of active filters */}
          <div className="sticky top-0 z-30 -mx-4 px-4 bg-bg pb-2 pt-[max(env(safe-area-inset-top),0.5rem)] sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
            <SearchField label="Search transactions" value={search} onChange={setSearch}>
              <button
                type="button"
                onClick={() => setFiltering(true)}
                aria-label={`Filters (${active.length} active)`}
                className="pressable flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full px-2 text-small text-accent"
              >
                <Sliders size={20} />
                {active.length || null}
              </button>
            </SearchField>
          </div>
          {/* Keep the top 4px of the pills' tap targets clear of the sticky background. */}
          <div className="pb-3 pt-1">
            <div className="flex flex-wrap items-stretch gap-2 [&>button]:grow">
              <Dropdown
                compact
                selected={!!date}
                label="Date"
                value={date ? (params.get('from') ?? '') + (params.get('to') ?? '') : ''}
                options={[
                  { label: 'Any time', value: '' },
                  ...ranges.map((range) => ({ label: range.label, value: range.from + range.to })),
                  { label: 'Custom dates', value: 'custom' },
                ]}
                onChange={(value: string) => {
                  const range = ranges.find((item) => item.from + item.to === value)
                  if (!value) setMany({ from: undefined, to: undefined })
                  else if (range) setMany({ from: range.from, to: range.to })
                  else setFiltering(true)
                }}
              >
                {date?.label ?? 'Date'}
              </Dropdown>
              <Dropdown
                compact
                selected={!!account}
                label="Account"
                value={filters.accountId ?? ''}
                options={[{ label: 'Any account', value: '' }, ...accountOptions(accounts.data ?? []).map(byText)]}
                onChange={(value: string) => set('accountId', value)}
              >
                {account?.name ?? 'Account'}
              </Dropdown>
              {!filters.uncategorized && (
                <Chip
                  active={filters.includeTransfers}
                  onClick={() => setMany({ includeTransfers: filters.includeTransfers ? undefined : 'true', personal: undefined })}
                >
                  Transfers
                </Chip>
              )}
            </div>
            {/* Only what's set, each one tap to remove. */}
            {(additional.length > 0 || active.length > 1) && (
              <div className="mt-2 flex flex-wrap gap-2">
                {additional.map((f) => (
                  <Chip key={f.keys.join('-')} active onClick={() => setMany(Object.fromEntries(f.keys.map((k) => [k, undefined])))}>
                    <span className="break-all">{f.label}</span> <X size={13} />
                  </Chip>
                ))}
                {active.length > 1 && <Chip onClick={() => setMany(Object.fromEntries(FILTER_KEYS.map((k) => [k, undefined])))}>Clear all</Chip>}
              </div>
            )}
          </div>

          {filters.uncategorized === 'true' && total != null && total > 0 && (
            <p className="ink-2 mt-1 rounded-box bg-surface-2 px-4 py-3 text-label leading-relaxed">Choose a category to sort future payments too.</p>
          )}

          <div ref={results} className="mt-2 space-y-5">
            {list.isLoading && (
              <div className="space-y-3">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-64 rounded-card" />
              </div>
            )}
            <QueryError error={list.error} retry={() => (list.isFetchNextPageError ? list.fetchNextPage() : list.refetch())} />
            {list.isSuccess && groups.length === 0 && (
              <Empty icon={Receipt} title="No transactions">
                {active.length > 0 || filters.q ? 'Nothing matches. Try another search, or clear a filter.' : 'Add a transaction or wait for a bank alert.'}
              </Empty>
            )}
            {groups.map((group, index) => (
              <section key={group.key}>
                <div className="mb-2 flex items-baseline justify-between px-1">
                  <span className="text-small font-semibold ink-2">{group.label}</span>
                  {group.out > 0 && <span className="tabular ink-3 text-caption font-medium">Spent {money(group.out)}</span>}
                </div>
                {/* Keep the stagger on the leading group without replaying it down the page. */}
                <List animate={index === 0}>
                  {group.items.map((t) => (
                    <ActivityRow key={t.id} txn={t} onOpen={setOpen} showDate={group.key === 'all'} />
                  ))}
                </List>
              </section>
            ))}
            {list.hasNextPage && (
              <Button variant="secondary" className="w-full" onClick={() => list.fetchNextPage()} disabled={list.isFetchingNextPage}>
                {list.isFetchingNextPage ? 'Loading…' : 'Load more'}
              </Button>
            )}
          </div>

          <Sheet open={filtering} onClose={() => setFiltering(false)} title="Filters">
            {filtering && <ActivityFilters params={params} onApply={(kv) => (setMany(kv), setFiltering(false))} />}
          </Sheet>
        </div>
        <DetailPanel title="Transaction" open={!!open} onClose={() => setOpen(null)}>
          {open && <TxnDetail key={open.id} txn={open} onClose={() => setOpen(null)} />}
        </DetailPanel>
      </div>
    </Page>
  )
}

/** Every filter the sheet sets, so "Clear all" clears them all. */
const FILTER_KEYS = [
  'merchant',
  'personal',
  'accountId',
  'categoryId',
  'uncategorized',
  'direction',
  'includeTransfers',
  'tag',
  'from',
  'to',
  'min',
  'max',
  'sort',
]

/** What's filtered, in words: one chip each, with the params it removes. */
function describe(p: URLSearchParams, accounts: { id: number; name: string }[], cats: { id: number; name: string }[]) {
  const out: { label: string; keys: string[] }[] = []
  if (p.get('merchant')) out.push({ label: p.get('merchant')!, keys: ['merchant'] })
  if (p.get('personal')) out.push({ label: 'My share', keys: ['personal'] })
  const acc = accounts.find((a) => String(a.id) === p.get('accountId'))
  if (acc) out.push({ label: acc.name, keys: ['accountId'] })
  const cat = cats.find((c) => String(c.id) === p.get('categoryId'))
  if (cat) out.push({ label: cat.name, keys: ['categoryId'] })
  if (p.get('uncategorized') === 'true') out.push({ label: 'No category', keys: ['uncategorized'] })
  if (p.get('direction')) out.push({ label: p.get('direction') === 'DEBIT' ? 'Money out' : 'Money in', keys: ['direction'] })
  if (p.get('includeTransfers') === 'true') out.push({ label: 'Transfers included', keys: ['includeTransfers'] })
  if (p.get('tag')) out.push({ label: `#${p.get('tag')}`, keys: ['tag'] })
  const pre = activityRanges().find((x) => x.from === p.get('from') && x.to === p.get('to'))
  if (pre) out.push({ label: pre.label, keys: ['from', 'to'] })
  else if (p.get('from') || p.get('to')) out.push({ label: [p.get('from') ?? '…', p.get('to') ?? '…'].join(' – '), keys: ['from', 'to'] })
  if (p.get('min') || p.get('max'))
    out.push({
      label: p.get('min') && p.get('max') ? `₹${p.get('min')}–${p.get('max')}` : p.get('min') ? `₹${p.get('min')} or more` : `Up to ₹${p.get('max')}`,
      keys: ['min', 'max'],
    })
  if (p.get('sort') && p.get('sort') !== 'newest') out.push({ label: `${p.get('sort')![0].toUpperCase()}${p.get('sort')!.slice(1)} first`, keys: ['sort'] })
  return out
}
