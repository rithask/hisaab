import { useState, type ReactNode } from 'react'
import { DatePicker } from './DatePicker'
import { accountOptions, categoryOptions } from './options'
import { Button, Chip, Dropdown, Field, FieldLabel, Input, Segmented, Toggle, type DropdownOption } from './ui'
import { useAccounts, useCategories } from '../hooks'
import { categoryIcon } from '../icons'
import { activityRanges } from '../period'

type Sort = 'newest' | 'oldest' | 'largest' | 'smallest'

/** All the filters in one sheet; nothing changes until "Show results". */
export function ActivityFilters({ params, onApply }: { params: URLSearchParams; onApply: (kv: Record<string, string | undefined>) => void }) {
  const accounts = useAccounts()
  const categories = useCategories()
  const [accountId, setAccountId] = useState(params.get('accountId') ?? '')
  // '' any, 'none' no category, or a category id
  const [category, setCategory] = useState(params.get('uncategorized') === 'true' ? 'none' : (params.get('categoryId') ?? ''))
  const [direction, setDirection] = useState<'' | 'DEBIT' | 'CREDIT'>((params.get('direction') as 'DEBIT' | 'CREDIT') ?? '')
  const [includeTransfers, setIncludeTransfers] = useState(params.get('includeTransfers') === 'true')
  const [from, setFrom] = useState(params.get('from') ?? '')
  const [to, setTo] = useState(params.get('to') ?? '')
  const [min, setMin] = useState(params.get('min') ?? '')
  const [max, setMax] = useState(params.get('max') ?? '')
  const [sort, setSort] = useState<Sort>((params.get('sort') as Sort) || 'newest')
  const invalidAmount = [min, max].some((value) => value && !Number.isFinite(Number(value)))
  const reversedRange = min && max && Number(min) > Number(max)
  const amountError = invalidAmount ? 'Enter a valid amount.' : reversedRange ? 'Minimum exceeds maximum.' : null
  const amountInput = (v: string) => v.replace(/[^\d.]/g, '')
  const kinds = direction === 'CREDIT' ? ['INCOME'] : direction === 'DEBIT' ? ['EXPENSE'] : ['EXPENSE', 'INCOME']
  const accountChoices = [{ value: '', label: 'Any account' }, ...accountOptions(accounts.data ?? []).map(byText)]
  const NoCategory = categoryIcon(null)
  const categoryChoices = [
    { value: '', label: 'Any category' },
    { value: 'none', label: 'No category', icon: <NoCategory size={20} className="ink-2" /> },
    ...categoryOptions((categories.data ?? []).filter((c) => kinds.includes(c.kind))).map(byText),
  ]
  return (
    <div className="space-y-5">
      <Group label="Money">
        <Segmented<'' | 'DEBIT' | 'CREDIT'>
          value={direction}
          onChange={(next) => {
            setDirection(next)
            const selected = categories.data?.find((item) => String(item.id) === category)
            if (selected && next && selected.kind !== (next === 'DEBIT' ? 'EXPENSE' : 'INCOME')) setCategory('')
          }}
          className="w-full"
          options={[
            { value: '', label: 'All' },
            { value: 'DEBIT', label: 'Out' },
            { value: 'CREDIT', label: 'In' },
          ]}
        />
      </Group>
      <Group label="Account">
        <Picker label="Account" value={accountId} onChange={setAccountId} options={accountChoices} />
      </Group>
      <Group label="Category">
        <Picker label="Category" value={category} onChange={setCategory} options={categoryChoices} />
      </Group>
      <Group label="When">
        <Chip active={!from && !to} onClick={() => (setFrom(''), setTo(''))}>
          Any time
        </Chip>
        {activityRanges().map((p) => (
          <Chip key={p.label} active={from === p.from && to === p.to} onClick={() => (setFrom(p.from), setTo(p.to))}>
            {p.label}
          </Chip>
        ))}
        <div className="mt-1 flex w-full gap-2">
          <Field label="From">
            <DatePicker value={from} max={to || undefined} onChange={setFrom} label="From" placeholder="Any" short clearable />
          </Field>
          <Field label="To">
            <DatePicker value={to} min={from || undefined} onChange={setTo} label="To" placeholder="Any" short clearable />
          </Field>
        </div>
      </Group>
      <details open={!!(min || max || sort !== 'newest')} className="space-y-3">
        <summary className="link cursor-pointer py-3 text-label">Amount and sorting</summary>
        <Group label="Amount (₹)">
          <div className="flex w-full gap-2">
            <Input inputMode="decimal" placeholder="At least" value={min} onChange={(e) => setMin(amountInput(e.target.value))} aria-label="Minimum amount" />
            <Input inputMode="decimal" placeholder="At most" value={max} onChange={(e) => setMax(amountInput(e.target.value))} aria-label="Maximum amount" />
          </div>
        </Group>
        <Group label="Sort by">
          <Segmented<Sort>
            value={sort}
            onChange={setSort}
            className="w-full"
            options={[
              { value: 'newest', label: 'Newest' },
              { value: 'oldest', label: 'Oldest' },
              { value: 'largest', label: 'Largest' },
              { value: 'smallest', label: 'Smallest' },
            ]}
          />
        </Group>
      </details>
      {category !== 'none' && (
        <div className="rounded-box bg-surface-2 px-4 py-2.5">
          <Toggle checked={includeTransfers} onChange={setIncludeTransfers} label="Include transfers" />
        </div>
      )}
      {amountError && (
        <p role="alert" className="text-negative">
          {amountError}
        </p>
      )}
      <Button
        disabled={!!amountError}
        className="w-full"
        onClick={() =>
          onApply({
            accountId: accountId || undefined,
            categoryId: category && category !== 'none' ? category : undefined,
            uncategorized: category === 'none' ? 'true' : undefined,
            direction: direction || undefined,
            personal: includeTransfers ? undefined : (params.get('personal') ?? undefined),
            includeTransfers: includeTransfers && category !== 'none' ? 'true' : undefined,
            from: from || undefined,
            to: to || undefined,
            min: min || undefined,
            max: max || undefined,
            sort: sort === 'newest' ? undefined : sort,
          })
        }
      >
        Show results
      </Button>
    </div>
  )
}

/** A choice kept as text, like the filters in the address. */
export const byText = (o: DropdownOption<number>): DropdownOption<string> => ({ ...o, value: String(o.value) })

/** A dropdown that shows the chosen option, icon and all. */
function Picker({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: DropdownOption<string>[] }) {
  const chosen = options.find((o) => o.value === value) ?? options[0]
  return (
    <Dropdown label={label} value={value} onChange={onChange} options={options}>
      {chosen.icon}
      <span className="truncate">{chosen.label}</span>
    </Dropdown>
  )
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  )
}
