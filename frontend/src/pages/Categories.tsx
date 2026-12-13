import { useQuery } from '@tanstack/react-query'
import { Plus, Trash } from '@phosphor-icons/react'
import { useState } from 'react'
import { api, type Category, type Rule } from '../api'
import { categoryIcon, tint } from '../icons'
import { Badge, Button, Confirm, ErrorText, Field, Input, List, PageHeader, QueryError, Section, Segmented, Select, Sheet, Page } from '../components/ui'
import { useCategories, useMoneyMutation } from '../hooks'

export default function Categories() {
  const cats = useCategories()
  const rules = useQuery({ queryKey: ['rules'], queryFn: () => api<Rule[]>('/rules') })
  const [tab, setTab] = useState<'categories' | 'rules'>('categories')
  const [search, setSearch] = useState('')
  const term = search.trim().toLowerCase()
  const categories = (cats.data ?? []).filter(category => category.name.toLowerCase().includes(term))
  const matchingRules = (rules.data ?? []).filter(rule =>
    rule.pattern.toLowerCase().includes(term) || rule.category.name.toLowerCase().includes(term))
  const [editCat, setEditCat] = useState<Category | 'new' | null>(null)
  const [newRule, setNewRule] = useState(false)
  const delRule = useMoneyMutation((id: number) => api(`/rules/${id}`, { method: 'DELETE' }))

  const ruleGroups: [string, Rule[]][] = [
    ['Learned from your corrections', matchingRules.filter((r) => r.source === 'LEARNED')],
    ['Your rules', matchingRules.filter((r) => r.source === 'MANUAL')],
    ['Built-in keywords', matchingRules.filter((r) => r.source === 'SYSTEM')],
  ]

  return (
    <Page>
      <PageHeader up={{ to: '/settings', label: 'Settings' }} title="Categories & rules" />
      <Segmented<'categories' | 'rules'>
        value={tab}
        onChange={value => { setTab(value); setSearch('') }}
        className="mb-2"
        options={[
          { value: 'categories', label: 'Categories' },
          { value: 'rules', label: 'Rules' },
        ]}
      />

      <Input type="search" value={search} onChange={event => setSearch(event.target.value)}
        aria-label={`Search ${tab}`} placeholder={`Search ${tab}`} />
      <QueryError error={cats.error} retry={() => cats.refetch()} />
      {tab === 'rules' && <QueryError error={rules.error} retry={() => rules.refetch()} />}
      {term && (tab === 'categories' ? cats.isSuccess && !categories.length : rules.isSuccess && !matchingRules.length) &&
        <p className="ink-2 py-4">No matching {tab}</p>}
      {tab === 'categories' ? (
        <>
          {(['EXPENSE', 'INCOME'] as const).filter(kind => categories.some(category => category.kind === kind)).map((k) => (
            <Section key={k} title={k === 'EXPENSE' ? 'Spending' : 'Income'}>
              <List>
                {categories
                  .filter((c) => c.kind === k)
                  .map((c) => {
                    const Icon = categoryIcon(c)
                    return (
                      <button key={c.id} onClick={() => setEditCat(c)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left row">
                        <span className="flex h-9 w-9 items-center justify-center rounded-field" style={{ background: tint(c.color), color: c.color }}>
                          <Icon size={18} />
                        </span>
                        <span className="flex-1 text-body font-medium">{c.name}</span>
                      </button>
                    )
                  })}
              </List>
            </Section>
          ))}
          <Button variant="secondary" className="mt-4 w-full" onClick={() => setEditCat('new')}>
            <Plus size={16} /> New category
          </Button>
        </>
      ) : (
        <>
          <p className="ink-2 mt-4 px-1 text-label">
            Merchant corrections take priority, then the longest matching keyword.
          </p>
          <Button variant="secondary" className="mt-3 w-full" onClick={() => setNewRule(true)}>
            <Plus size={16} /> Keyword rule
          </Button>
          <ErrorText error={delRule.error} />
          {ruleGroups.map(([title, list]) =>
            list.length === 0 ? null : (
              <Section key={title} title={title}>
                <List>
                  {list.map((r) => (
                    <div key={r.id} className="flex items-center gap-2 px-4 py-2.5 text-label">
                      <span className="flex-1 truncate">
                        {r.matchType === 'MERCHANT' ? '' : 'contains '}
                        <b>“{r.pattern}”</b>
                      </span>
                      <Badge>{r.category.name}</Badge>
                      {r.hits > 0 && <span className="ink-3 text-caption">{r.hits}×</span>}
                      <Confirm ask={`Delete the rule for “${r.pattern}”?`} yes="Delete" busy={delRule.isPending} onYes={() => delRule.mutate(r.id)}>
                        {ask => <button className="link tap ink-3 p-1" onClick={ask} aria-label={`Delete rule for ${r.pattern}`}><Trash size={17} /></button>}
                      </Confirm>
                    </div>
                  ))}
                </List>
              </Section>
            ),
          )}
        </>
      )}

      <Sheet open={!!editCat} onClose={() => setEditCat(null)} title={editCat === 'new' ? 'New category' : 'Edit category'}>
        {editCat && <CategoryForm cat={editCat === 'new' ? undefined : editCat} onDone={() => setEditCat(null)} />}
      </Sheet>
      <Sheet open={newRule} onClose={() => setNewRule(false)} title="Keyword rule">
        {newRule && <RuleForm onDone={() => setNewRule(false)} />}
      </Sheet>
    </Page>
  )
}

function CategoryForm({ cat, onDone }: { cat?: Category; onDone: () => void }) {
  const [name, setName] = useState(cat?.name ?? '')
  const [kind, setKind] = useState<'EXPENSE' | 'INCOME'>(cat?.kind ?? 'EXPENSE')
  const [color, setColor] = useState(cat?.color ?? '#64748b')
  const save = useMoneyMutation(() => api(cat ? `/categories/${cat.id}` : '/categories', { method: cat ? 'PUT' : 'POST', body: { name, kind, color } }), onDone)
  const del = useMoneyMutation(() => api(`/categories/${cat!.id}`, { method: 'DELETE' }), onDone)
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        save.mutate(undefined)
      }}
    >
      <Field label="Name">
        <Input required value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Type">
        <Select value={kind} onChange={(e) => setKind(e.target.value as 'EXPENSE' | 'INCOME')}>
          <option value="EXPENSE">Spending</option>
          <option value="INCOME">Income</option>
        </Select>
      </Field>
      <Field label="Colour">
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-11 w-20 cursor-pointer rounded-box bg-transparent" />
      </Field>
      <ErrorText error={save.error ?? del.error} />
      <Button type="submit" className="w-full">
        Save
      </Button>
      {cat && (
        <Confirm ask="Delete this category? Its transactions become uncategorised." yes="Delete" busy={del.isPending} onYes={() => del.mutate(undefined)}>
          {(ask) => (
            <Button type="button" variant="danger" className="w-full" onClick={ask}>
              Delete
            </Button>
          )}
        </Confirm>
      )}
    </form>
  )
}

function RuleForm({ onDone }: { onDone: () => void }) {
  const cats = useCategories()
  const [pattern, setPattern] = useState('')
  const [categoryId, setCategoryId] = useState<number | ''>('')
  const save = useMoneyMutation(() => api('/rules', { body: { matchType: 'CONTAINS', pattern, categoryId } }), onDone)
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        save.mutate(undefined)
      }}
    >
      <Field label="When merchant or description contains the word(s)">
        <Input required autoFocus value={pattern} onChange={(e) => setPattern(e.target.value)} placeholder="e.g. decathlon" />
      </Field>
      <Field label="Categorise as">
        <Select required value={categoryId} onChange={(e) => setCategoryId(Number(e.target.value))}>
          <option value="">Choose…</option>
          {(cats.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.kind === 'EXPENSE' ? 'spending' : 'income'})
            </option>
          ))}
        </Select>
      </Field>
      <ErrorText error={save.error} />
      <Button type="submit" className="w-full">
        Save rule
      </Button>
    </form>
  )
}
