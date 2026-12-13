import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { ChatText, GraduationCap, EnvelopeOpen, EnvelopeSimple, ShieldCheck, UploadSimple } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { StatementForm } from '../components/StatementForm'
import { Link, useSearchParams } from 'react-router-dom'
import { api, qs, type Email, type EmailStatus, type TeachResult } from '../api'
import { Badge, Button, Chip, Dropdown, QueryError, Skeleton, Confirm, cx, Empty, ErrorText, List, Notice, PageHeader, Sheet, Page } from '../components/ui'
import { count, dateTime } from '../format'
import { SyncMail } from '../components/SyncMail'
import { useAccounts, useMoneyMutation, useSettings } from '../hooks'
import SmsPasteSheet from '../components/SmsPasteSheet'
import TeachForm from '../components/TeachForm'

const tone: Record<EmailStatus, 'positive' | 'attention' | 'negative' | 'neutral' | 'accent'> = {
  NEEDS_REVIEW: 'attention',
  PARSED: 'positive',
  ERROR: 'negative',
  IGNORED: 'neutral',
  DUPLICATE: 'neutral',
  STATEMENT: 'accent',
}
// In plain words, for the badges and filters.
const label = (s: EmailStatus) => ({ PARSED: 'Recorded', NEEDS_REVIEW: 'To review', ERROR: "Couldn't read", IGNORED: 'Skipped', DUPLICATE: 'Duplicate', STATEMENT: 'Statement' })[s]

export default function Inbox() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ''
  const filter = Object.hasOwn(tone, status) ? status as EmailStatus : ''
  const setFilter = (value: EmailStatus | '') => setParams(value ? { status: value } : {}, { replace: true })
  const all = useInfiniteQuery({
    queryKey: ['inbox', filter],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api<Email[]>('/emails' + qs({ status: filter, page: pageParam })),
    getNextPageParam: (last, pages) => last.length === 50 ? pages.length : undefined,
  })
  const messages = all.data?.pages.flat()
  const [open, setOpen] = useState<number | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  // Text shared into the installed app (Android: Share → Money) lands here as ?text=…; read it as an SMS.
  const [shared] = useState(() => {
    const p = new URLSearchParams(window.location.search)
    const text = [p.get('text'), p.get('title')].find((x) => x && /\d/.test(x)) ?? p.get('text') ?? ''
    return text.trim()
  })
  const [pasting, setPasting] = useState(!!shared)
  useEffect(() => {
    if (shared) window.history.replaceState(null, '', '/inbox')
  }, [shared])

  const mailConfigured = useSettings().data?.mail.configured
  const upload = useMoneyMutation(
    (f: File) => {
      const form = new FormData()
      form.append('file', f)
      return api<{ added: boolean }>('/emails/upload', { form })
    },
    (r) => setMsg(r.added ? 'Email processed.' : 'Already seen this email.'),
  )

  return (
    <Page>
      <PageHeader up={{ to: '/settings', label: 'Settings' }} title="Messages" />
      <div className="flex flex-wrap items-center gap-2">
        {mailConfigured && <SyncMail />}
        <Button variant="secondary" size="sm" onClick={() => setPasting(true)}>
          <ChatText size={16} /> Paste SMS
        </Button>
        <Button variant="secondary" size="sm" disabled={upload.isPending} onClick={() => fileRef.current?.click()}>
          <UploadSimple size={16} /> Upload email
        </Button>
        <input ref={fileRef} type="file" accept=".eml,message/rfc822" className="hidden" onChange={(e) => (e.target.files?.[0] && upload.mutate(e.target.files[0]), (e.target.value = ''))} />
      </div>
      {msg && (
        <div className="mt-3">
          <Notice tone="neutral">{msg}</Notice>
        </div>
      )}
      <ErrorText error={upload.error} />
      <QueryError error={all.error} retry={() => all.refetch()} />

      <div className="mt-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Chip active={filter === 'NEEDS_REVIEW'} onClick={() => setFilter('NEEDS_REVIEW')}>To review</Chip>
          <Chip active={!filter} onClick={() => setFilter('')}>All</Chip>
          <Dropdown compact selected={!!filter && filter !== 'NEEDS_REVIEW'} label="Filter messages" value={filter || undefined} onChange={setFilter}
            options={(Object.keys(tone) as EmailStatus[]).map(value => ({ value, label: label(value) }))}>
            {filter && filter !== 'NEEDS_REVIEW' ? label(filter) : 'Filter'}
          </Dropdown>
        </div>
        {all.isLoading && <Skeleton className="h-48 rounded-card" />}
        {messages?.length === 0 ? (
          <Empty icon={EnvelopeSimple} title={filter ? "No matching messages" : "No messages yet"}>
            {filter ? 'Try another filter.' : <Link className="link inline-block py-3" to="/settings/mail">Set up alerts</Link>}
          </Empty>
        ) : (
          <EmailList items={messages ?? []} onOpen={setOpen} />
        )}
        {all.hasNextPage && <Button className="mt-3 w-full" variant="secondary" disabled={all.isFetchingNextPage} onClick={() => all.fetchNextPage()}>Load more</Button>}
      </div>

      <SmsPasteSheet open={pasting} onClose={() => setPasting(false)} initialText={shared} />
      <Sheet view open={open != null} onClose={() => setOpen(null)} title="Message">
        {open != null && <EmailView id={open} onDone={() => setOpen(null)} />}
      </Sheet>
    </Page>
  )
}

function messageTitle(message: Email) {
  if (message.hold) return 'Verify sender'
  if (message.parser === 'card-bill') return message.status === 'NEEDS_REVIEW' ? 'Check card bill' : 'Card bill'
  if (message.status === 'ERROR') return 'Check message format'
  return message.subject || (message.channel === 'SMS' ? 'Bank SMS' : 'Bank email')
}

function EmailList({ items, onOpen }: { items: Email[]; onOpen: (id: number) => void }) {
  return (
    <List>
      {items.map((e) => (
        <button key={e.id} onClick={() => onOpen(e.id)} className="flex w-full items-start gap-3 px-4 py-3 text-left row">
          <span className={cx('mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-field bg-surface-2', e.status === 'PARSED' ? 'text-accent' : 'ink-2')}>
            {e.channel === 'SMS' ? <ChatText size={17} /> : <EnvelopeOpen size={17} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center justify-between gap-2">
              <span className="truncate text-label font-semibold">{messageTitle(e)}</span>
              <Badge tone={tone[e.status]}>{label(e.status)}</Badge>
            </span>
            <span className="ink-2 block truncate text-caption">
              {e.channel === 'SMS' ? 'SMS' : e.fromAddress || 'Email'} · {dateTime(e.receivedAt)}
            </span>
            {e.note && (e.status === 'NEEDS_REVIEW' || e.status === 'ERROR') && <span className="mt-1 line-clamp-2 text-small text-attention">{e.note}</span>}
          </span>
        </button>
      ))}
    </List>
  )
}

export function EmailView({ id, onDone }: { id: number; onDone: () => void }) {
  const e = useQuery({ queryKey: ['email', id], queryFn: () => api<Email>(`/emails/${id}`) })
  const reprocess = useMoneyMutation(() => api<Email>(`/emails/${id}/reprocess`, { method: 'POST' }))
  const dismiss = useMoneyMutation(() => api(`/emails/${id}/ignore`, { method: 'POST' }), onDone)
  const skip = useMoneyMutation(() => api<{ learned: boolean; conflicts: number; alsoSkipped: number }>(`/emails/${id}/not-a-transaction`, { method: 'POST' }))
  const trust = useMoneyMutation(() => api<{ domain: string; recorded: number }>(`/emails/${id}/trust-sender`, { method: 'POST' }))
  const [teaching, setTeaching] = useState(false)
  const [taught, setTaught] = useState<TeachResult | null>(null)
  if (e.error) return <QueryError error={e.error} retry={() => e.refetch()} />
  if (!e.data) return <Skeleton className="h-48 rounded-card" />
  const bill = e.data.parser === 'card-bill'
  const teachable = !bill && e.data.status !== 'STATEMENT'
  const pending = e.data.status === 'NEEDS_REVIEW' || e.data.status === 'ERROR' || e.data.status === 'IGNORED'
  return (
    <div className="space-y-4">
      <div>
        <p className="font-semibold">{messageTitle(e.data)}</p>
        <p className="ink-2 text-caption">
          {e.data.fromAddress || (e.data.channel === 'SMS' ? 'SMS' : 'Email')} · {dateTime(e.data.receivedAt)}
        </p>
        <div className="mt-2">
          <Badge tone={tone[e.data.status]}>{label(e.data.status)}</Badge>
        </div>
        {e.data.note && <p className={cx('mt-2 text-label', bill && !pending ? 'ink-2' : 'text-attention')}>{e.data.note}</p>}
        {reprocess.data && (
          <div className="mt-2">
            <Notice tone={['PARSED', 'STATEMENT'].includes(reprocess.data.status) ? 'positive' : 'attention'}>
              Result: {label(reprocess.data.status)}
              {reprocess.data.note ? ` — ${reprocess.data.note}` : ''}
            </Notice>
          </div>
        )}
      </div>
      {!teaching && e.data.bodyText && (
        <details>
          <summary className="link cursor-pointer py-3">View original</summary>
          <pre className="max-h-[45dvh] overflow-auto whitespace-pre-wrap break-words rounded-card bg-surface-2 p-3 font-mono text-caption leading-relaxed">{e.data.bodyText}</pre>
        </details>
      )}
      {taught && (
        <Notice tone="positive">
          {taught.txnId ? 'Recorded.' : 'Already recorded.'}
          {taught.learnedFormat
            ? ' Similar messages will be read automatically.'
            : taught.conflicts > 0
              ? ' Format conflicts with existing rules and was skipped.'
              : ' Amount missing from the message. Format skipped.'}
          {taught.learnedAccount && ' Account remembered.'}
          {taught.category && ` Category · ${taught.category}.`}
          {taught.categoryByWording && ' Similar messages will use this category.'}
          {taught.pausedFormat && ' Previous format paused in Learned rules.'}
          {taught.alsoFixed > 0 && ` Also recorded · ${count(taught.alsoFixed)}.`}
        </Notice>
      )}
      {bill && !e.data.hold && pending && <BillReview onSaved={() => reprocess.mutate(undefined)} />}
      {bill && <Link className="link tap flex items-center" to="/accounts">Accounts & cards</Link>}
      <ErrorText error={dismiss.error ?? reprocess.error ?? skip.error ?? trust.error} />
      {teachable && teaching && <TeachForm id={id} onDone={(r) => (setTaught(r), setTeaching(false))} />}
      {teachable && !teaching && !taught && !trust.data && e.data.hold !== 'UNKNOWN_SENDER' && (
        <Button variant={pending ? 'primary' : 'secondary'} className="w-full" onClick={() => setTeaching(true)}>
          <GraduationCap size={18} /> {e.data.status === 'PARSED' ? 'Correct message' : 'Teach Hisaab'}
        </Button>
      )}
      {e.data.status === 'PARSED' && !teaching && !taught && !skip.data && (
        <Confirm ask="Remove its transaction and skip messages worded like this?" yes="Remove" busy={skip.isPending} onYes={() => skip.mutate(undefined)}>
          {(ask) => (
            <button className="pressable ink-2 min-h-11 w-full text-center text-label font-medium" onClick={ask}>
              Not a transaction
            </button>
          )}
        </Confirm>
      )}
      {skip.data && (
        <Notice tone={skip.data.learned ? 'positive' : 'attention'}>
          {skip.data.learned
            ? `Ignored. Messages worded like this are skipped from now on${skip.data.alsoSkipped > 0 ? `, and ${skip.data.alsoSkipped} waiting one${skip.data.alsoSkipped > 1 ? 's were' : ' was'} skipped too` : ''}.`
            : skip.data.conflicts > 0
              ? `Ignored, but not learned: you taught ${skip.data.conflicts > 1 ? `${skip.data.conflicts} messages` : 'a message'} worded like this as a transaction.`
              : 'Ignored.'}
        </Notice>
      )}
      {trust.data && (
        <Notice tone="positive">
          Alerts from {trust.data.domain} are trusted now. {trust.data.recorded > 0 ? `${count(trust.data.recorded)} held email${trust.data.recorded > 1 ? 's were' : ' was'} recorded.` : ''}
        </Notice>
      )}
      {e.data.hold === 'UNKNOWN_SENDER' && e.data.status === 'NEEDS_REVIEW' && !trust.data && (
        <Confirm
          ask={<span className="break-words">Trust {e.data.senderDomain}? Hisaab will process held and future alerts from this domain.</span>}
          yes="Trust"
          busy={trust.isPending}
          onYes={() => trust.mutate(undefined)}
        >
          {(ask) => <Button className="w-full" onClick={ask}><ShieldCheck size={18} /> Trust sender</Button>}
        </Confirm>
      )}
      {pending && !teaching && !taught && !trust.data && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" className="flex-1" disabled={reprocess.isPending} onClick={() => reprocess.mutate(undefined)}>
            Try again
          </Button>
          {bill && e.data.status !== 'IGNORED' && (
            <Button variant="secondary" className="flex-1" disabled={dismiss.isPending} onClick={() => dismiss.mutate(undefined)}>
              Dismiss alert
            </Button>
          )}
          {!bill && e.data.status !== 'IGNORED' && !skip.data && (
            <Confirm ask="Skip this and similar messages?" yes="Skip" busy={skip.isPending} onYes={() => skip.mutate(undefined)}>
              {(ask) => <Button variant="secondary" className="flex-1" onClick={ask}>Not a transaction</Button>}
            </Confirm>
          )}
        </div>
      )}
    </div>
  )
}


/** Never infer the card from an ambiguous alert. Confirm the original through the usual statement editor. */
function BillReview({ onSaved }: { onSaved: () => void }) {
  const accounts = useAccounts()
  const [id, setId] = useState<number>()
  const cards = accounts.data?.filter(account => account.card && !account.archived) ?? []
  const selected = cards.find(account => account.id === id)
  if (!cards.length) return null
  return (
    <>
      <Dropdown label="Choose card" value={id} onChange={setId} options={cards.map(card => ({
        value: card.id, label: card.name, detail: card.last4 ? '••' + card.last4 : undefined,
      }))}>Confirm original bill</Dropdown>
      <Sheet open={!!selected} onClose={() => setId(undefined)} title="Confirm bill">
        {selected && <StatementForm account={selected} done={() => { setId(undefined); onSaved() }} />}
      </Sheet>
    </>
  )
}
