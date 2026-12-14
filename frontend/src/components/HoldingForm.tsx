import { useQuery } from '@tanstack/react-query'
import { Trash } from '@phosphor-icons/react'
import { useState } from 'react'
import { api, type Holding, type MfScheme } from '../api'
import { dateTime, money, money0 } from '../format'
import { useMoneyMutation } from '../hooks'
import { Button, Confirm, cx, ErrorText, Field, Input, Notice, Segmented } from './ui'

export function HoldingForm({ type, holding, onClose }: { type: 'STOCK' | 'MF'; holding?: Holding; onClose: () => void }) {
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
  const save = useMoneyMutation('prices',
    () =>
      api(holding ? `/holdings/${holding.id}` : '/holdings', {
        method: holding ? 'PUT' : 'POST',
        body: { assetType: type, symbol, exchange: type === 'STOCK' ? exchange : null, name, quantity: Number(quantity), avgPrice: Number(avgPrice) },
      }),
    onClose,
  )
  const del = useMoneyMutation('prices', () => api(`/holdings/${holding!.id}`, { method: 'DELETE' }), onClose)

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (symbol && !save.isPending) save.mutate(undefined)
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
      <Button type="submit" className="w-full" disabled={!symbol} pending={save.isPending}>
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
