import { DetailPanel } from '../components/DetailPanel'
import { useQuery } from '@tanstack/react-query'
import { ArrowsClockwise, ChartLineUp, PiggyBank, Plus, Trash, UploadSimple } from '@phosphor-icons/react'
import ImportHoldings from '../components/ImportHoldings'
import { useSearchParams } from 'react-router-dom'
import { useState } from 'react'
import { api, type Holding, type MfScheme, type Portfolio } from '../api'
import { AllocationBar } from '../components/charts'
import {
  Badge,
  Button,
  Card,
  Confirm,
  cx,
  Empty,
  ErrorText,
  Field,
  IconButton,
  Input,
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
  const pf = useQuery({ queryKey: ['holdings'], queryFn: () => api<Portfolio>('/holdings') })
  const [adding, setAdding] = useState<'STOCK' | 'MF' | null>(null)
  const [editing, setEditing] = useState<Holding | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [menu, setMenu] = useState<'add' | 'import' | null>(null)
  const [selected, setSelected] = useState<Holding | null>(null)
  const [params, setParams] = useSearchParams()
  const view = params.get('type') ?? 'all'
  const refresh = useMoneyMutation(
    () => api<{ stocksUpdated: number }>('/prices/refresh', { method: 'POST' }),
    (r) => setMsg(`Updated ${r.stocksUpdated} stock prices and mutual fund NAVs.`),
  )
  if (pf.error && !pf.data) return <QueryError error={pf.error} retry={() => pf.refetch()} />
  if (!pf.data) return <PageSkeleton />
  const p = pf.data
  const stocks = p.holdings.filter((h) => h.assetType === 'STOCK')
  const funds = p.holdings.filter((h) => h.assetType === 'MF')
  const value = (hs: Holding[]) => hs.reduce((s, h) => s + (h.currentValue ?? h.invested), 0)
  const up = p.pnl >= 0

  return (
    <Page>
      <div className="group grid grid-cols-1 gap-x-6 xl:has-[[data-detail]]:grid-cols-2">
        <div className="min-w-0">
          <PageHeader
            back={MORE}
            title="Investments"
            action={
              <IconButton
                icon={ArrowsClockwise}
                label={refresh.isPending ? 'Refreshing…' : 'Refresh prices'}
                onClick={() => refresh.mutate(undefined)}
                disabled={refresh.isPending}
                spinning={refresh.isPending}
              />
            }
          />

          <Card className="p-5">
            <p className="ink-2 text-small font-medium">Current value</p>
            <BigMoney value={p.currentValue} paise={false} className="mt-1 block text-display-sm leading-tight" />
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Badge tone={up ? 'positive' : 'negative'} className="text-caption">
                {up ? '▲' : '▼'} {money0(Math.abs(p.pnl))} ({percent(p.pnlPct, 2)})
              </Badge>
              {p.dayChange !== 0 && (
                <Badge tone={p.dayChange >= 0 ? 'positive' : 'negative'} className="text-caption">
                  Today {p.dayChange >= 0 ? '+' : '−'}
                  {money0(Math.abs(p.dayChange))}
                </Badge>
              )}
            </div>
            <p className="ink-2 mt-3 text-label">Invested {money(p.invested)}</p>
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

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <Segmented
              className="min-w-44 flex-1"
              value={view}
              onChange={(type) => setParams({ type }, { replace: true })}
              options={[
                { value: 'all', label: 'All' },
                { value: 'STOCK', label: 'Stocks' },
                { value: 'MF', label: 'Funds' },
              ]}
            />
            <Button size="sm" onClick={() => setMenu('add')}>
              <Plus size={16} /> Add
            </Button>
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
          <ErrorText error={refresh.error ?? pf.error} />

          {p.holdings.length === 0 && (
            <div className="mt-6">
              <Empty icon={PiggyBank} title="No holdings yet">
                Add stocks and mutual funds, or import your Zerodha holdings CSV.
              </Empty>
            </div>
          )}
          {((view === 'STOCK' && !stocks.length) || (view === 'MF' && !funds.length)) && !!p.holdings.length && (
            <Empty icon={PiggyBank} title="No matching holdings" />
          )}
          <div className="grid grid-cols-1 gap-x-4 lg:grid-cols-2 group-has-[[data-detail]]:grid-cols-1">
            {view !== 'MF' && stocks.length > 0 && (
              <Section title={`Stocks · ${stocks.length}`}>
                <HoldingList items={stocks} onPick={setSelected} color="var(--c-stock)" />
              </Section>
            )}
            {view !== 'STOCK' && funds.length > 0 && (
              <Section title={`Mutual funds · ${funds.length}`}>
                <HoldingList items={funds} onPick={setSelected} color="var(--c-fund)" />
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
        <DetailPanel half open={!!selected} title={selected?.name ?? 'Holding'} onClose={() => setSelected(null)}>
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
                  setSelected(null)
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
                {Number(h.quantity)} {h.assetType === 'MF' ? (Number(h.quantity) === 1 ? 'unit' : 'units') : Number(h.quantity) === 1 ? 'share' : 'shares'} ·
                avg {money(h.avgPrice)}
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="tabular block text-body font-semibold">{money0(h.currentValue ?? h.invested)}</span>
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

function HoldingForm({ type, holding, onClose }: { type: 'STOCK' | 'MF'; holding?: Holding; onClose: () => void }) {
  const [symbol, setSymbol] = useState(holding?.symbol ?? '')
  const [name, setName] = useState(holding?.name ?? '')
  const [exchange, setExchange] = useState<'NSE' | 'BSE'>((holding?.exchange as 'NSE' | 'BSE') ?? 'NSE')
  const [quantity, setQuantity] = useState(holding ? String(holding.quantity) : '')
  const [avgPrice, setAvgPrice] = useState(holding ? String(holding.avgPrice) : '')
  const [search, setSearch] = useState('')
  const schemes = useQuery({
    queryKey: ['mf', search],
    queryFn: () => api<MfScheme[]>('/mf/search?q=' + encodeURIComponent(search)),
    enabled: type === 'MF' && !holding && search.trim().length >= 3,
  })
  const save = useMoneyMutation(
    () =>
      api(holding ? `/holdings/${holding.id}` : '/holdings', {
        method: holding ? 'PUT' : 'POST',
        body: { assetType: type, symbol, exchange: type === 'STOCK' ? exchange : null, name, quantity: Number(quantity), avgPrice: Number(avgPrice) },
      }),
    onClose,
  )
  const del = useMoneyMutation(() => api(`/holdings/${holding!.id}`, { method: 'DELETE' }), onClose)

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        save.mutate(undefined)
      }}
    >
      {holding && (
        <div className="rounded-card bg-surface-2 p-4">
          <p className="font-semibold">{holding.name}</p>
          <div className="mt-2 grid grid-cols-3 gap-2 text-caption">
            <div>
              <p className="ink-2">Last price</p>
              <p className="tabular text-label font-semibold">{money(holding.lastPrice)}</p>
            </div>
            <div>
              <p className="ink-2">Value</p>
              <p className="tabular text-label font-semibold">{money0(holding.currentValue)}</p>
            </div>
            <div>
              <p className="ink-2">P&L</p>
              <p className={cx('tabular text-label font-semibold', (holding.pnl ?? 0) >= 0 ? 'text-positive' : 'text-negative')}>{money0(holding.pnl)}</p>
            </div>
          </div>
          {holding.priceAsOf && <p className="ink-3 mt-2 text-micro">Price as of {dateTime(holding.priceAsOf)}</p>}
        </div>
      )}
      {type === 'STOCK'
        ? !holding && (
            <>
              <Field label="Symbol" hint="NSE trading symbol, e.g. RELIANCE, TCS, NIFTYBEES">
                <Input required autoFocus value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} />
              </Field>
              <Segmented<'NSE' | 'BSE'>
                value={exchange}
                onChange={setExchange}
                options={[
                  { value: 'NSE', label: 'NSE' },
                  { value: 'BSE', label: 'BSE' },
                ]}
              />
            </>
          )
        : !holding && (
            <div>
              <Field label="Search fund" hint='e.g. "parag flexi direct growth"'>
                <Input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} />
              </Field>
              {symbol && <Notice>Selected: {name}</Notice>}
              <div className="mt-2 max-h-56 space-y-1 overflow-y-auto">
                {(schemes.data ?? []).map((s) => (
                  <button
                    type="button"
                    key={s.code}
                    onClick={() => (setSymbol(s.code), setName(s.name), setSearch(''))}
                    className="row block w-full rounded-box px-3 py-2.5 text-left text-label"
                  >
                    <span className="font-medium">{s.name}</span>
                    <span className="ink-2 block text-caption">
                      NAV {s.nav} · {s.navDate}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
      <div className="flex gap-3">
        <Field label={type === 'MF' ? 'Units' : 'Quantity'}>
          <Input required inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        </Field>
        <Field label={type === 'MF' ? 'Avg NAV' : 'Avg price'}>
          <Input required inputMode="decimal" value={avgPrice} onChange={(e) => setAvgPrice(e.target.value)} />
        </Field>
      </div>
      <ErrorText error={save.error ?? del.error} />
      <Button type="submit" className="w-full" disabled={save.isPending || !symbol}>
        Save
      </Button>
      {holding && (
        <Confirm ask="Remove this holding?" yes="Remove" busy={del.isPending} onYes={() => del.mutate(undefined)}>
          {(ask) => (
            <Button type="button" variant="danger" className="w-full" onClick={ask}>
              <Trash size={16} /> Remove
            </Button>
          )}
        </Confirm>
      )}
    </form>
  )
}
