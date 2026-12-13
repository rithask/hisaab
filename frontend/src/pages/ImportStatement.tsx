import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, CheckCircle, FilePdf, Question, UploadSimple, WarningCircle } from '@phosphor-icons/react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, ApiError, type ImportLine, type ImportResult, type LineDecision, type StatementImport } from '../api'
import { Badge, Button, Card, Chip, Confirm, cx, ErrorText, Field, Input, List, Page, PageHeader, PageSkeleton, Section, Toggle, IconBadge } from '../components/ui'
import { StatementPassword } from '../components/StatementPassword'
import { fileSize, formatDay, money, shortDate, timeZone } from '../format'
import { useAccounts, useMoneyMutation } from '../hooks'

const dayLabel = (d: string) => formatDay(d, { day: 'numeric', month: 'short' })
const timeLabel = (t?: string) => (t ? new Date(`2000-01-01T${t}`).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : null)
const signed = (l: { direction: string; amount: number }) => (l.direction === 'CREDIT' ? '+' : '−') + money(l.amount)
/** Details worth telling me about; the bank's raw description is saved too, but quietly. */
const visibleFills = (l: ImportLine) => l.fills.filter((f) => f.field !== 'description')

/** /import: pick a statement PDF (and its password). /import/:id: review it before anything is saved. */
export default function ImportStatement() {
  const { id } = useParams()
  return id ? <Review id={Number(id)} /> : <Upload />
}

// ---- step 1: upload -------------------------------------------------------------------------------------

function Upload() {
  const nav = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [credentials, setCredentials] = useState({ password: '', remember: false })
  const pending = useQuery({ queryKey: ['statement-imports'], queryFn: () => api<StatementImport[]>('/statement-imports') })

  const upload = useMoneyMutation(
    () => {
      const f = new FormData()
      f.append('file', file!)
      const { password, remember } = credentials
      if (password) f.append('password', password)
      f.append('remember', String(remember))
      return api<StatementImport>('/statement-imports', { form: f })
    },
    (r) => nav(`/import/${r.id}`, { replace: true }),
  )
  const err = upload.error
  const needPassword = err instanceof ApiError && err.code === 'PASSWORD'

  return (
    <Page>
      <PageHeader up={{ to: '/statements', label: 'Statements' }} title="Import statement" />

      <Card className="p-5">
        <input ref={fileRef} type="file" accept="application/pdf,.pdf" className="hidden" disabled={upload.isPending} onChange={(event) => {
          setFile(event.target.files?.[0] ?? null)
          setCredentials({ password: '', remember: false })
          upload.reset()
        }} />
        <button onClick={() => fileRef.current?.click()} className="pressable flex w-full items-center gap-3 rounded-box border border-dashed border-line-strong p-4 text-left">
          <IconBadge icon={file ? FilePdf : UploadSimple} size="lg" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-body font-medium">{file ? file.name : 'Choose PDF'}</span>
            {file && <span className="ink-2 block text-small">{fileSize(file.size)} · Change PDF</span>}
          </span>
        </button>
        <details className="text-small">
          <summary className="link cursor-pointer py-3">Supported banks</summary>
          <p className="ink-2 mb-3">Canara and Axis accounts · Axis and HDFC cards</p>
        </details>
        <StatementPassword required={needPassword} value={credentials} onChange={setCredentials} />
        <div className="mt-4">
          <ErrorText error={err} />
        </div>
        <Button className="mt-3 w-full" disabled={!file || upload.isPending || (needPassword && !credentials.password)} onClick={() => upload.mutate(undefined)}>
          {upload.isPending ? 'Reading statement…' : 'Review statement'}
        </Button>
        <p className="ink-3 mt-3 text-center text-small">Review transactions before adding them.</p>
      </Card>

      {(pending.data ?? []).length > 0 && (
        <Section title="To review">
          <List>
            {pending.data!.map((p) => (
              <Link key={p.id} to={`/import/${p.id}`} className="flex items-center gap-3 px-4 py-3 row">
                <FilePdf size={20} className="ink-2" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-medium">{p.label}</span>
                  <span className="ink-2 block text-small">
                    {p.lines.length} transactions{p.from ? ` · ${shortDate(p.from)} – ${shortDate(p.to!)}` : ''}
                  </span>
                </span>
                <ArrowRight size={16} className="ink-3" />
              </Link>
            ))}
          </List>
        </Section>
      )}
    </Page>
  )
}

// ---- step 2: review -------------------------------------------------------------------------------------

function Review({ id }: { id: number }) {
  const qc = useQueryClient()
  const key = ['statement-import', id]
  const q = useQuery({ queryKey: key, queryFn: () => api<StatementImport>(`/statement-imports/${id}`) })
  const accounts = useAccounts()
  const [fixStart, setFixStart] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)
  const nav = useNavigate()
  const put = (v: StatementImport) => qc.setQueryData(key, v)

  // Each response contains the whole review. Apply bulk choices in order to avoid stale summaries.
  const decide = useMoneyMutation(async ({ lines, decision }: { lines: ImportLine[]; decision: LineDecision }) => {
    setFixStart(false)
    for (const line of lines) {
      if (line.decision === decision) continue
      put(await api<StatementImport>(`/statement-imports/${id}/lines/${line.id}`, { method: 'PUT', body: { decision } }))
    }
  })
  const commit = useMoneyMutation((adjustBalance: boolean) => api<ImportResult>(`/statement-imports/${id}/commit`, { body: { fixStart: adjustBalance } }), setResult)
  const cancel = useMoneyMutation(() => api(`/statement-imports/${id}`, { method: 'DELETE' }), () => nav('/import', { replace: true }))

  const d = q.data
  const groups = useMemo(() => {
    const ls = d?.lines ?? []
    return {
      ask: ls.filter((l) => l.kind === 'POSSIBLE' || (l.uncertain && l.kind === 'NEW')),
      fresh: ls.filter((l) => l.kind === 'NEW' && !l.uncertain),
      known: ls.filter((l) => l.kind === 'MATCH'),
    }
  }, [d])

  if (result) return <Done result={result} account={d?.account?.name} accountId={d?.account?.id} />
  if (!d) return q.error ? <Page><ErrorText error={q.error} /></Page> : <PageSkeleton />
  if (d.status !== 'REVIEW')
    return (
      <Page>
        <PageHeader up={{ to: '/statements', label: 'Statements' }} title="Import statement" />
        <Card className="p-5 text-body">This statement was already {d.status.toLowerCase()}.</Card>
      </Page>
    )

  const busy = decide.isPending || commit.isPending || cancel.isPending
  const openingBalance = accounts.data?.find((account) => account.id === d.account?.id)?.openingBalance
  const unanswered = d.lines.filter((l) => !l.decision).length
  const adding = d.lines.filter((l) => l.decision === 'ADD').length
  const merging = d.lines.filter((line) => line.decision === 'MERGE').length
  const skipping = d.lines.filter((line) => line.decision === 'SKIP').length
  const filling = d.lines.filter((l) => l.decision === 'MERGE' && visibleFills(l).length > 0).length
  const checksOk = d.checks.every((c) => c.ok)
  const allBefore = d.accountStart && d.lines.length > 0 && d.lines.every((l) => l.beforeStart)

  // What the app will show at the statement's end once the chosen lines are added.
  const projected =
    d.balance &&
    d.balance.appNow + d.lines.filter((l) => l.decision === 'ADD' && !l.beforeStart && l.date <= d.balance!.at).reduce((s, l) => s + (l.balanceEffect ?? 0), 0)
  const gap = d.balance && projected != null ? Math.round((d.balance.statement - projected) * 100) / 100 : 0

  return (
    <Page className="pb-40 lg:pb-0">
      <PageHeader up={{ to: '/statements', label: 'Statements' }} title="Review statement" subtitle={`${d.label}${d.last4 ? ` ••${d.last4}` : ''}${d.from ? ` · ${shortDate(d.from)} – ${shortDate(d.to!)}` : ''}`} />

      {/* Did we read it right? */}
      <Card className="flex items-start gap-3 p-4">
        {checksOk ? <CheckCircle size={22} weight="fill" className="mt-0.5 shrink-0 text-positive" /> : <WarningCircle size={22} weight="fill" className="mt-0.5 shrink-0 text-negative" />}
        <div className="min-w-0 text-label">
          <p className="font-medium">{checksOk ? `Totals match · ${d.lines.length} transactions` : 'Some rows may have been misread'}</p>
          {!checksOk && <p className="ink-2 mt-0.5">Check these totals before importing.</p>}
          {!checksOk &&
            d.checks
              .filter((c) => !c.ok)
              .map((c) => (
                <p key={c.label} className="mt-1 text-negative">
                  {c.label}: {c.detail}
                </p>
              ))}
        </div>
      </Card>

      {!d.account ? (
        <AccountPicker imp={d} onPicked={put} />
      ) : (
        <>
          <Section title={d.account.name}>
            <Card className="space-y-2 p-4 text-label">
              <p className="flex justify-between">New <b>{adding}</b></p>
              <p className="flex justify-between">Already recorded <b>{merging}</b></p>
              {skipping > 0 && <p className="flex justify-between">Skipped <b>{skipping}</b></p>}
              {filling > 0 && <p className="ink-2">Adding details to {filling} existing entries.</p>}
              {unanswered > 0 && <p className="flex justify-between text-attention">To review <b>{unanswered}</b></p>}
              {allBefore && <p className="ink-2">All entries predate your starting balance on {shortDate(d.accountStart!)}.</p>}
            </Card>
          </Section>

          <fieldset disabled={busy} className="min-w-0">
            {groups.ask.length > 0 && (
              <Section title={`Check entries (${groups.ask.length})`}>
                <div className="space-y-3">
                  {groups.ask.map((l) => (
                    <AskCard key={l.id} l={l} onDecide={(decision) => decide.mutate({ lines: [l], decision })} />
                  ))}
                </div>
              </Section>
            )}

            {groups.fresh.length > 0 && (
              <Section
                title={`New (${groups.fresh.length})`}
                action={
                  <button
                    className="link tap text-label text-accent"
                    onClick={() => {
                      const all = groups.fresh.every((l) => l.decision === 'ADD')
                      decide.mutate({ lines: groups.fresh, decision: all ? 'SKIP' : 'ADD' })
                    }}
                  >
                    {groups.fresh.every((l) => l.decision === 'ADD') ? 'Skip all' : 'Add all'}
                  </button>
                }
              >
                <List>
                  {groups.fresh.map((l) => (
                    <Row key={l.id} l={l} on={l.decision === 'ADD'} onToggle={() => decide.mutate({ lines: [l], decision: l.decision === 'ADD' ? 'SKIP' : 'ADD' })} />
                  ))}
                </List>
              </Section>
            )}

            {groups.known.length > 0 && (
              <Section title={`Already recorded (${groups.known.length})`}>
                <List>
                  {groups.known.map((l) => (
                    <Row
                      key={l.id}
                      l={l}
                      on={l.decision === 'MERGE'}
                      onToggle={() => decide.mutate({ lines: [l], decision: l.decision === 'MERGE' ? 'ADD' : 'MERGE' })}
                      known
                    />
                  ))}
                </List>
                <p className="ink-3 mt-2 px-1 text-small">Uncheck a match to add it as a separate transaction.</p>
              </Section>
            )}

            {d.notInStatement.length > 0 && (
              <Section title="Outside this statement">
                <List>
                  {d.notInStatement.map((t) => (
                    <div key={t.id} className="flex items-center gap-3 px-4 py-3">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body">{t.counterparty ?? 'Unnamed'}</span>
                        <span className="ink-2 block text-small">
                          {dayLabel(t.occurredAt.slice(0, 10))} · from {t.source.toLowerCase()}
                        </span>
                      </span>
                      <span className="tabular text-body">{signed(t)}</span>
                    </div>
                  ))}
                </List>
                <p className="ink-3 mt-2 px-1 text-small">These entries stay unchanged. Check for duplicates.</p>
              </Section>
            )}

            {d.balance && projected != null && (
              <Section title="Balance check">
                <Card>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className="ink-2 text-small">Statement on {shortDate(d.balance.at)}</p>
                      <p className="display mt-0.5 text-subheading">{money(d.balance.statement)}</p>
                    </div>
                    <div>
                      <p className="ink-2 text-small">Before adjustment</p>
                      <p className={cx('display mt-0.5 text-subheading', gap !== 0 && 'text-negative')}>{money(projected)}</p>
                    </div>
                  </div>
                  {gap === 0 ? (
                    <p className="mt-3 flex items-center gap-1.5 text-label text-positive">
                      <CheckCircle size={16} weight="fill" /> Balances match.
                    </p>
                  ) : (
                    <div className="mt-3 border-t border-line pt-3">
                      <p className="ink-2 text-label leading-relaxed">
                        Difference · <b className="text-ink">{money(Math.abs(gap))}</b>. Check for missing transactions first.
                      </p>
                      <div className="mt-2">
                        <Toggle checked={fixStart} onChange={setFixStart} label="Adjust starting balance" />
                        {openingBalance != null && (
                          <p className="ink-2 mt-2 text-label">Estimated change · {money(openingBalance)} → {money(openingBalance + gap)}</p>
                        )}
                      </div>
                    </div>
                  )}
                </Card>
              </Section>
            )}
          </fieldset>
        </>
      )}

      {/* Always-visible action */}
      <div className="glass fixed inset-x-0 bottom-[calc(4rem+max(env(safe-area-inset-bottom),0.5rem))] z-40 border-t border-line px-4 py-3 lg:static lg:mt-8 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
        <div className="mx-auto max-w-2xl">
          <ErrorText error={commit.error ?? decide.error ?? cancel.error} />
          {d.account && (
            <p role="status" className="ink-2 mb-2 text-center text-small">
              {decide.isPending ? 'Saving choices…' : unanswered ? `${unanswered} to review` : `${adding} new · ${merging} to merge`}
              {fixStart && gap !== 0 && ' · Adjust starting balance'}
            </p>
          )}
          <Confirm ask="Discard this review? No transactions will be imported." yes="Discard" busy={busy} onYes={() => cancel.mutate(undefined)}>
            {(ask) => (
              <div className="flex gap-2">
                <Button variant="secondary" onClick={ask} disabled={busy}>Cancel</Button>
                {d.account && (
                  <Button className="flex-1" disabled={unanswered > 0 || busy} onClick={() => commit.mutate(fixStart && gap !== 0)}>
                    {commit.isPending ? 'Importing…' : 'Import'}
                  </Button>
                )}
              </div>
            )}
          </Confirm>
        </div>
      </div>
    </Page>
  )
}

function Row({ l, on, onToggle, known }: { l: ImportLine; on: boolean; onToggle: () => void; known?: boolean }) {
  return (
    <button aria-pressed={on} onClick={onToggle} className="flex w-full items-center gap-3 px-4 py-3 text-left row">
      <Check on={on} />
      <span className={cx('min-w-0 flex-1', !on && 'opacity-50')}>
        <span className="block truncate text-body">{l.counterparty ?? l.description}</span>
        <span className="ink-2 block truncate text-small">
          {dayLabel(l.date)}
          {l.time ? `, ${timeLabel(l.time)}` : ''}
          {known && visibleFills(l).length > 0 && on ? ` · adds ${visibleFills(l).map((f) => f.label.toLowerCase()).join(', ')}` : ''}
          {known && visibleFills(l).length === 0 ? ' · nothing new' : ''}
          {!known && l.beforeStart ? ' · history only' : ''}
        </span>
      </span>
      <span className={cx('tabular shrink-0 text-body font-medium', l.direction === 'CREDIT' && 'text-positive', !on && 'opacity-50')}>{signed(l)}</span>
    </button>
  )
}

function Check({ on }: { on: boolean }) {
  return (
    <span className={cx('flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-quick', on ? 'border-ink bg-ink text-surface' : 'border-line-strong')}>
      {on && (
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
          <path d="M2.5 6.2 5 8.5l4.5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </span>
  )
}

/** One possible match (or an unreadable row), side by side, with the three possible answers. */
function AskCard({ l, onDecide }: { l: ImportLine; onDecide: (d: LineDecision) => void }) {
  const m = l.match
  return (
    <Card className="p-4">
      <p className="flex items-start gap-2 text-label">
        <Question size={18} className="mt-0.5 shrink-0 text-accent" />
        <span>{m ? 'Is this the same transaction?' : l.uncertain}</span>
      </p>
      <div className={cx('mt-3 grid gap-2', m && 'grid-cols-2')}>
        <Side title="Statement" name={l.counterparty ?? l.description} when={`${dayLabel(l.date)}${l.time ? `, ${timeLabel(l.time)}` : ''}`} amount={signed(l)} />
        {m && <Side title={`In the app (${m.source.toLowerCase()})`} name={m.counterparty ?? 'Unnamed'} when={new Date(m.occurredAt).toLocaleString('en-IN', { timeZone: timeZone(), day: 'numeric', month: 'short', ...(m.timeEstimated ? {} : { hour: 'numeric', minute: '2-digit' }) })} amount={signed(m)} />}
      </div>
      {l.matchReason && <p className="ink-2 mt-2 text-small">{l.matchReason}.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {m && (
          <Chip active={l.decision === 'MERGE'} onClick={() => onDecide('MERGE')}>
            Same
          </Chip>
        )}
        <Chip active={l.decision === 'ADD'} onClick={() => onDecide('ADD')}>
          {m ? 'Add separately' : 'Add'}
        </Chip>
        <Chip active={l.decision === 'SKIP'} onClick={() => onDecide('SKIP')}>
          Skip
        </Chip>
      </div>
    </Card>
  )
}

function Side({ title, name, when, amount }: { title: string; name?: string; when: string; amount: string }) {
  return (
    <div className="min-w-0 rounded-field bg-surface-2 p-3">
      <p className="ink-3 text-caption">{title}</p>
      <p className="mt-0.5 truncate text-label font-medium">{name ?? '—'}</p>
      <p className="ink-2 text-caption">{when}</p>
      <p className="tabular mt-1 text-label font-semibold">{amount}</p>
    </div>
  )
}

/** The statement's account isn't set up: pick one, or create it from what the statement says. */
function AccountPicker({ imp, onPicked }: { imp: StatementImport; onPicked: (v: StatementImport) => void }) {
  const accounts = useAccounts()
  const card = imp.accountType === 'CREDIT_CARD'
  const [name, setName] = useState(imp.label.replace(/ statement$/i, ''))
  const [balance, setBalance] = useState(imp.closing != null ? String(imp.closing) : '')
  const [limit, setLimit] = useState(imp.creditLimit != null ? String(imp.creditLimit) : '')
  const pick = useMoneyMutation((accountId: number) => api<StatementImport>(`/statement-imports/${imp.id}/account`, { method: 'PUT', body: { accountId } }), onPicked)
  const create = useMoneyMutation(
    () =>
      api<{ id: number }>('/accounts', {
        body: {
          name: name.trim(),
          type: imp.accountType,
          institution: imp.institution,
          last4: imp.last4 ?? null,
          openingBalance: Number(balance || 0),
          openingDate: new Date().toISOString(),
          creditLimit: card && limit ? Number(limit) : null,
        },
      }),
    (a) => pick.mutate(a.id),
  )
  const options = (accounts.data ?? []).filter((a) => !a.archived && (a.type === 'CREDIT_CARD') === card)

  return (
    <Section title="Which account is this?">
      <Card className="p-4">
        <p className="ink-2 text-label leading-relaxed">
          No {card ? 'card' : 'account'} ending <b className="text-ink">{imp.last4 ?? '????'}</b> is set up yet.
        </p>
        <fieldset className="mt-3 flex min-w-0 flex-wrap gap-2" disabled={create.isPending || pick.isPending}>
          {options.map((a) => (
            <Chip key={a.id} active={false} onClick={() => pick.mutate(a.id)}>
              {a.name}
            </Chip>
          ))}
        </fieldset>
        <fieldset className="mt-4 min-w-0 space-y-3" disabled={create.isPending || pick.isPending}>
          <legend className="font-medium">New {card ? 'card' : 'account'}</legend>
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field
            label={card ? 'Outstanding today (₹)' : 'Balance today (₹)'}
            hint={card ? `Check today's outstanding with your bank, including recent payments.` : undefined}
          >
            <Input inputMode="decimal" value={balance} onChange={(e) => setBalance(e.target.value.replace(/[^\d.]/g, ''))} />
          </Field>
          {card && (
            <Field label="Credit limit (optional, ₹)">
              <Input inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value.replace(/[^\d.]/g, ''))} />
            </Field>
          )}
          <ErrorText error={create.error ?? pick.error} />
          <Button className="w-full" disabled={!name.trim() || create.isPending || pick.isPending} onClick={() => create.mutate(undefined)}>
            Create and continue
          </Button>
          <p className="ink-3 text-small">Earlier transactions will be added as history.</p>
        </fieldset>
      </Card>
    </Section>
  )
}

function Done({ result, account, accountId }: { result: ImportResult; account?: string; accountId?: number }) {
  const parts: ReactNode[] = []
  if (result.added) parts.push(`${result.added} added`)
  if (result.updated) parts.push(`${result.updated} merged`)
  if (result.skipped) parts.push(`${result.skipped} skipped`)
  return (
    <Page>
      <div className="flex flex-col items-center pt-16 text-center">
        <CheckCircle size={56} weight="fill" className="text-positive" />
        <h1 className="mt-4 text-subheading font-bold">Statement imported</h1>
        <p className="ink-2 mt-1.5 max-w-xs text-body">{parts.join(', ') || 'Nothing to change'}.</p>
        {result.startingBalance != null && (
          <p className="ink-2 mt-1 max-w-xs text-body">
            Starting balance corrected to <b className="text-ink">{money(result.startingBalance)}</b>.
          </p>
        )}
        <div className="mt-6 flex w-full max-w-xs flex-col gap-2">
          {accountId && (
            <Link aria-label={`View activity for ${account}`} to={`/transactions?accountId=${accountId}`}>
              <Button className="w-full">View activity</Button>
            </Link>
          )}
          <Link to="/import">
            <Button variant="secondary" className="w-full">
              Import another
            </Button>
          </Link>
        </div>
        <Badge className="mt-6">The PDF is saved under Statements</Badge>
      </div>
    </Page>
  )
}
