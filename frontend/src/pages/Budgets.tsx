import { DetailPanel } from '../components/DetailPanel'
import { useQuery } from '@tanstack/react-query'
import { CaretRight, Target } from '@phosphor-icons/react'
import { Link, useSearchParams } from 'react-router-dom'
import { activityLink, endOf } from '../period'
import { useState } from 'react'
import { api, type Budget } from '../api'
import {
  Button,
  Card,
  Confirm,
  ErrorText,
  QueryError,
  Meter,
  Empty,
  FeatureGate,
  Input,
  List,
  Page,
  PageHeader,
  PageSkeleton,
  Section,
  Sheet,
  IconBadge,
  MORE,
} from '../components/ui'
import { moneyAuto, monthKey } from '../format'
import { categoryIcon } from '../icons'
import { useCategories, useFeature, useMoneyMutation } from '../hooks'

const barColor = (b: Budget) => (b.status === 'OVER' ? 'var(--negative)' : b.status === 'WARN' ? 'var(--attention)' : 'var(--positive)')

/** Monthly limits per spending category, with how this month is going. */
export default function Budgets() {
  const on = useFeature('budgets')
  const q = useQuery({ queryKey: ['budgets'], queryFn: () => api<Budget[]>('/budgets'), enabled: on === true })
  const [editing, setEditing] = useState<{ categoryId?: number; limit?: number } | null>(null)
  const [params, setParams] = useSearchParams()
  const month = monthKey() + '-01'
  const priority = { OVER: 0, WARN: 1, OK: 2 }
  const list = [...(q.data ?? [])].sort((a, b) => priority[a.status] - priority[b.status] || b.pct - a.pct)
  const selected = list.find((budget) => String(budget.categoryId) === params.get('category'))
  const close = () => setParams({}, { replace: true })
  const limit = list.reduce((s, b) => s + b.limit, 0)
  const spent = list.reduce((s, b) => s + b.spent, 0)

  return (
    <FeatureGate on={on} name="Budgets">
      <Page>
        <div className="group grid grid-cols-1 gap-x-6 xl:has-[[data-detail]]:grid-cols-2">
          <div className="min-w-0">
            <PageHeader
              back={MORE}
              title="Budgets"
              subtitle="This month"
              action={
                <Button size="sm" onClick={() => setEditing({})}>
                  Add
                </Button>
              }
            />
            {q.error ? (
              <QueryError error={q.error} retry={() => q.refetch()} />
            ) : !q.data ? (
              <PageSkeleton />
            ) : list.length === 0 ? (
              <Empty icon={Target} title="No budgets yet" action={<Button onClick={() => setEditing({})}>Set a budget</Button>}>
                Pick a category and a monthly limit. Home shows how you're doing and warns you before you go over.
              </Empty>
            ) : (
              <>
                <Card>
                  <p className="ink-2 text-small">Budgeted categories</p>
                  <p className="display mt-0.5 text-heading">
                    {moneyAuto(spent)} <span className="ink-3 text-title font-medium">of {moneyAuto(limit)}</span>
                  </p>
                  {limit > 0 && <Meter pct={(100 * spent) / limit} className="mt-3" />}
                  <p className="mt-2 text-label">
                    {moneyAuto(Math.abs(limit - spent))} {spent > limit ? 'over budget' : 'remaining'}
                  </p>
                </Card>
                <Section title="Categories">
                  <List>
                    {list.map((b) => (
                      <button
                        key={b.categoryId}
                        onClick={() => setParams({ category: String(b.categoryId) }, { replace: true })}
                        className="row block w-full px-4 py-3 text-left"
                      >
                        <BudgetLine b={b} />
                      </button>
                    ))}
                  </List>
                </Section>
              </>
            )}
            <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing?.categoryId ? 'Edit budget' : 'New budget'}>
              {editing && (
                <BudgetForm
                  initial={editing}
                  taken={list.map((b) => b.categoryId)}
                  onDone={() => {
                    setEditing(null)
                    close()
                  }}
                />
              )}
            </Sheet>
          </div>
          <DetailPanel half open={!!selected && !editing} onClose={close} title={selected?.name ?? 'Budget'}>
            {selected && (
              <div className="space-y-4">
                <BudgetLine b={selected} />
                <Link className="link tap block text-accent" to={activityLink(month, endOf('month', month), 'DEBIT', selected.categoryId)}>
                  View transactions <CaretRight className="inline" size={14} />
                </Link>
                <Button className="w-full" onClick={() => setEditing(selected)}>
                  Edit budget
                </Button>
              </div>
            )}
          </DetailPanel>
        </div>
      </Page>
    </FeatureGate>
  )
}

export function BudgetLine({ b }: { b: Budget }) {
  const Icon = categoryIcon(b)
  return (
    <div className="flex items-center gap-3">
      <IconBadge icon={Icon} color={b.color} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
          <span className="truncate text-body font-medium">{b.name}</span>
          <span className="tabular text-label">
            <b>{moneyAuto(b.spent)}</b> <span className="ink-3">/ {moneyAuto(b.limit)}</span>
          </span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full rounded-full transition-[width] duration-base" style={{ width: `${Math.min(100, b.pct)}%`, background: barColor(b) }} />
        </div>
        <p className="ink-2 mt-1 text-caption">
          {b.status === 'OVER'
            ? `${moneyAuto(-b.remaining)} over`
            : `${moneyAuto(b.remaining)} left${b.projected > b.limit ? ` · on pace for ${moneyAuto(b.projected)}` : ''}`}
        </p>
      </div>
    </div>
  )
}

function BudgetForm({ initial, taken, onDone }: { initial: { categoryId?: number; limit?: number }; taken: number[]; onDone: () => void }) {
  const cats = useCategories()
  const [categoryId, setCategoryId] = useState<number | undefined>(initial.categoryId)
  const [limit, setLimit] = useState(initial.limit ? String(initial.limit) : '')
  const save = useMoneyMutation('budgets', () => api(`/budgets/${categoryId}`, { method: 'PUT', body: { limit: Number(limit) } }), onDone)
  const remove = useMoneyMutation('budgets', () => api(`/budgets/${initial.categoryId}`, { method: 'DELETE' }), onDone)
  const options = (cats.data ?? []).filter((c) => c.kind === 'EXPENSE' && (!taken.includes(c.id) || c.id === initial.categoryId))
  return (
    <div className="space-y-4">
      {!initial.categoryId && (
        <div className="flex flex-wrap gap-2">
          {options.map((c) => (
            <button
              key={c.id}
              onClick={() => setCategoryId(c.id)}
              className={'pressable h-10 rounded-full px-4 text-label ' + (categoryId === c.id ? 'bg-ink text-surface' : 'bg-surface-2')}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}
      <Input
        inputMode="decimal"
        aria-label="Monthly limit (₹)"
        placeholder="Monthly limit (₹)"
        value={limit}
        onChange={(e) => setLimit(e.target.value.replace(/[^\d.]/g, ''))}
        autoFocus
      />
      <Button className="w-full" disabled={!categoryId || !(Number(limit) > 0) || remove.isPending || save.isPending} onClick={() => save.mutate(undefined)}>
        Save budget
      </Button>
      <ErrorText error={save.error ?? remove.error} />
      {initial.categoryId && (
        <Confirm ask="Remove this budget? Transactions will stay." yes="Remove" busy={remove.isPending} onYes={() => remove.mutate(undefined)}>
          {(ask) => (
            <Button variant="danger" className="w-full" disabled={save.isPending} onClick={ask}>
              Remove budget
            </Button>
          )}
        </Confirm>
      )}
    </div>
  )
}
