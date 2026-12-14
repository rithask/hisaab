import { DetailPanel } from '../components/DetailPanel'
import { useQuery } from '@tanstack/react-query'
import { ArrowsClockwise, ChartLineUp, PiggyBank, Plus, UploadSimple } from '@phosphor-icons/react'
import { HoldingForm } from '../components/HoldingForm'
import ImportHoldings from '../components/ImportHoldings'
import { useSearchParams } from 'react-router-dom'
import { useState } from 'react'
import { api, type Holding, type Portfolio } from '../api'
import { AllocationBar } from '../components/charts'
import {
  Badge,
  Button,
  Card,
  ChangedValue,
  cx,
  Empty,
  ErrorText,
  IconButton,
  List,
  Notice,
  PageHeader,
  PageSkeleton,
  QueryError,
  Section,
  Segmented,
  Sheet,
  Page,
  BigMoney,
  IconBadge,
  MORE,
} from '../components/ui'
import { dateTime, money, money0, percent } from '../format'
import { useMoneyMutation } from '../hooks'

export default function Invest() {
  const portfolio = useQuery({ queryKey: ['holdings'], queryFn: () => api<Portfolio>('/holdings') })
  const [adding, setAdding] = useState<'STOCK' | 'MF' | null>(null)
  const [editing, setEditing] = useState<Holding | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [menu, setMenu] = useState<'add' | 'import' | null>(null)
  const [selectedId, setSelectedId] = useState<number>()
  const [params, setParams] = useSearchParams()
  const view = params.get('type') ?? 'all'
  const refresh = useMoneyMutation('prices',
    () => api<{ stocksUpdated: number; navsLoaded: number }>('/prices/refresh', { method: 'POST' }),
    ({ stocksUpdated, navsLoaded }) => setMsg(
      stocksUpdated || navsLoaded ? `Updated ${stocksUpdated} stock prices · Loaded ${navsLoaded} fund NAVs` : 'No prices updated.',
    ),
  )
  if (portfolio.error && !portfolio.data) return <QueryError error={portfolio.error} retry={() => portfolio.refetch()} />
  if (!portfolio.data) return <PageSkeleton />
  const { holdings } = portfolio.data
  const selected = holdings.find((holding) => holding.id === selectedId)
  const stocks = holdings.filter((h) => h.assetType === 'STOCK')
  const funds = holdings.filter((h) => h.assetType === 'MF')
  const value = (hs: Holding[]) => hs.reduce((s, h) => s + (h.currentValue ?? h.invested), 0)
  const up = portfolio.data.pnl >= 0

  return (
    <Page>
      <div className="group grid grid-cols-1 gap-x-6 xl:has-[[data-detail]]:grid-cols-2">
        <div className="min-w-0">
          <PageHeader
            back={MORE}
            title="Investments"
            action={<IconButton icon={Plus} variant="create" label="Add investment" onClick={() => setMenu('add')} />}
          />

          <Card className="p-5">
            <div className="flex items-center justify-between">
              <p className="ink-2 text-small font-medium">Current value</p>
              <IconButton
                icon={ArrowsClockwise}
                label={refresh.isPending ? 'Refreshing…' : 'Refresh prices'}
                onClick={() => {
                  setMsg(null)
                  refresh.mutate(undefined)
                }}
                disabled={refresh.isPending}
                spinning={refresh.isPending}
              />
            </div>
            <BigMoney value={portfolio.data.currentValue} paise={false} className="mt-1 block text-display-sm leading-tight" />
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Badge tone={up ? 'positive' : 'negative'} className="text-caption">
                {up ? '▲' : '▼'} {money0(Math.abs(portfolio.data.pnl))} ({percent(portfolio.data.pnlPct, 2)})
              </Badge>
              {portfolio.data.dayChange !== 0 && (
                <Badge tone={portfolio.data.dayChange >= 0 ? 'positive' : 'negative'} className="text-caption">
                  Today {portfolio.data.dayChange >= 0 ? '+' : '−'}
                  {money0(Math.abs(portfolio.data.dayChange))}
                </Badge>
              )}
            </div>
            <p className="ink-2 mt-3 text-label">Invested {money(portfolio.data.invested)}</p>
            {stocks.length > 0 && funds.length > 0 && (
              <div className="mt-4">
                <AllocationBar
                  parts={[
                    { label: 'Stocks', value: value(stocks), color: 'var(--c-stock)' },
                    { label: 'Mutual funds', value: value(funds), color: 'var(--c-fund)' },
                  ]}
                />
              </div>
            )}
          </Card>

          <div className="mt-4">
            <Segmented
              value={view}
              onChange={(type) => {
                setSelectedId(undefined)
                setParams({ type }, { replace: true })
              }}
              options={[
                { value: 'all', label: 'All' },
                { value: 'STOCK', label: 'Stocks' },
                { value: 'MF', label: 'Funds' },
              ]}
            />
          </div>
          <Sheet half open={menu === 'add'} title="Add investment" onClose={() => setMenu(null)}>
            <div className="space-y-3">
              <Button
                className="w-full"
                onClick={() => {
                  setMenu(null)
                  setAdding('STOCK')
                }}
              >
                Stock
              </Button>
              <Button
                className="w-full"
                variant="secondary"
                onClick={() => {
                  setMenu(null)
                  setAdding('MF')
                }}
              >
                Mutual fund
              </Button>
              <Button className="w-full" variant="secondary" onClick={() => setMenu('import')}>
                <UploadSimple /> Import holdings
              </Button>
            </div>
          </Sheet>
          <Sheet open={menu === 'import'} title="Import holdings" onClose={() => setMenu(null)}>
            {menu === 'import' && (
              <ImportHoldings
                onDone={(message) => {
                  setMenu(null)
                  setMsg(message)
                }}
              />
            )}
          </Sheet>
          {msg && (
            <div className="mt-3">
              <Notice>{msg}</Notice>
            </div>
          )}
          <ErrorText error={refresh.error ?? portfolio.error} />

          {holdings.length === 0 && (
            <div className="mt-6">
              <Empty icon={PiggyBank} title="No holdings yet">
                Add stocks and mutual funds, or import your Zerodha holdings CSV.
              </Empty>
            </div>
          )}
          {((view === 'STOCK' && !stocks.length) || (view === 'MF' && !funds.length)) && !!holdings.length && (
            <div className="mt-6">
              <Empty icon={PiggyBank} title="No matching holdings" />
            </div>
          )}
          <div
            className={cx(
              'grid grid-cols-1 gap-x-4',
              view === 'all' && stocks.length > 0 && funds.length > 0 && 'lg:grid-cols-2 group-has-[[data-detail]]:grid-cols-1',
            )}
          >
            {view !== 'MF' && stocks.length > 0 && (
              <Section title={`Stocks · ${stocks.length}`}>
                <HoldingList items={stocks} onPick={(holding) => setSelectedId(holding.id)} color="var(--c-stock)" />
              </Section>
            )}
            {view !== 'STOCK' && funds.length > 0 && (
              <Section title={`Mutual funds · ${funds.length}`}>
                <HoldingList items={funds} onPick={(holding) => setSelectedId(holding.id)} color="var(--c-fund)" />
              </Section>
            )}
          </div>
          <Sheet
            open={!!adding || !!editing}
            onClose={() => (setAdding(null), setEditing(null))}
            title={editing ? (editing.assetType === 'STOCK' ? editing.symbol : 'Mutual fund') : adding === 'MF' ? 'Add mutual fund' : 'Add stock'}
          >
            {(adding || editing) && (
              <HoldingForm type={editing?.assetType ?? adding!} holding={editing ?? undefined} onClose={() => (setAdding(null), setEditing(null))} />
            )}
          </Sheet>
        </div>
        <DetailPanel half open={!!selected} title={selected?.name ?? 'Holding'} onClose={() => setSelectedId(undefined)}>
          {selected && (
            <div className="space-y-3">
              <BigMoney value={selected.currentValue ?? selected.invested} className="text-display-sm" />
              <p>
                {selected.quantity} {selected.assetType === 'MF' ? 'units' : 'shares'} · Average {money(selected.avgPrice)}
              </p>
              <p>Invested {money(selected.invested)}</p>
              <p>{selected.lastPrice != null ? 'Last price ' + money(selected.lastPrice) : 'No price yet'}</p>
              {selected.priceAsOf && <p className="ink-2">{dateTime(selected.priceAsOf)}</p>}
              <Button
                className="w-full"
                onClick={() => {
                  setEditing(selected)
                  setSelectedId(undefined)
                }}
              >
                Edit holding
              </Button>
            </div>
          )}
        </DetailPanel>
      </div>
    </Page>
  )
}

function HoldingList({ items, onPick, color }: { items: Holding[]; onPick: (h: Holding) => void; color: string }) {
  return (
    <List>
      {items.map((h) => {
        const up = (h.pnl ?? 0) >= 0
        const label =
          h.assetType === 'STOCK'
            ? h.symbol.slice(0, 4)
            : h.name
                .replace(/[^A-Za-z ]/g, '')
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((w) => w[0])
                .join('')
        return (
          <button key={h.id} onClick={() => onPick(h)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left row">
            <IconBadge icon={h.assetType === 'MF' && !label ? ChartLineUp : undefined} color={color} className="text-micro font-semibold tracking-wide">
              {label}
            </IconBadge>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-body font-semibold">{h.assetType === 'STOCK' ? h.symbol : h.name}</span>
              <span className="ink-2 block truncate text-caption">
                {Number(h.quantity)} {h.assetType === 'MF' ? (Number(h.quantity) === 1 ? 'unit' : 'units') : Number(h.quantity) === 1 ? 'share' : 'shares'}
                <span className="hidden sm:inline"> · avg {money(h.avgPrice)}</span>
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="tabular block text-body font-semibold">
                <ChangedValue value={h.currentValue ?? h.invested}>{money0(h.currentValue ?? h.invested)}</ChangedValue>
              </span>
              {h.pnl != null ? (
                <span className={cx('tabular block text-caption font-semibold', up ? 'text-positive' : 'text-negative')}>
                  {up ? '+' : '−'}
                  {percent(h.pnlPct ?? 0)}
                </span>
              ) : (
                <span className="ink-3 block text-micro">no price yet</span>
              )}
            </span>
          </button>
        )
      })}
    </List>
  )
}
