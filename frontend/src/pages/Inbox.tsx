import { useQuery } from '@tanstack/react-query'
import { ArrowsClockwise, ChatText, GraduationCap, EnvelopeOpen, EnvelopeSimple, ShieldCheck, UploadSimple } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, qs, type Email, type EmailStatus, type TeachResult } from '../api'
import { Badge, Button, Chip, Confirm, cx, Empty, ErrorText, List, Notice, PageHeader, Section, Sheet, Page } from '../components/ui'
import { count, dateTime } from '../format'
import { useMoneyMutation } from '../hooks'
import SmsPasteSheet from '../components/SmsPasteSheet'
import TeachForm from '../components/TeachForm'

const tone: Record<EmailStatus, 'positive' | 'attention' | 'negative' | 'neutral' | 'accent'> = {
  PARSED: 'positive',
  NEEDS_REVIEW: 'attention',
  ERROR: 'negative',
  IGNORED: 'neutral',
  DUPLICATE: 'neutral',
  STATEMENT: 'accent',
}
// In plain words, for the badges and filters.
const label = (s: EmailStatus) => ({ PARSED: 'recorded', NEEDS_REVIEW: 'needs you', ERROR: "couldn't read", IGNORED: 'skipped', DUPLICATE: 'already recorded', STATEMENT: 'statement' })[s]

export default function Inbox() {
  const [filter, setFilter] = useState<EmailStatus | ''>('')
  const all = useQuery({ queryKey: ['emails', filter], queryFn: () => api<Email[]>('/emails' + qs({ status: filter })) })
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

  const sync = useMoneyMutation(() => api<{ fetched: number; processed: number; error?: string }>('/mail/sync', { method: 'POST' }), (r) =>
    setMsg(r.error ? `Sync failed: ${r.error}` : `Checked mailbox: ${r.fetched} new message(s).`),
  )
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
      <PageHeader up={{ to: '/settings', label: 'Settings' }} title="Messages" subtitle="Every bank email and SMS the app has seen" />
      <div className="grid grid-cols-3 gap-2">
        <Button variant="secondary" size="sm" className="h-11 whitespace-nowrap px-2 text-small" onClick={() => sync.mutate(undefined)} disabled={sync.isPending}>
          <ArrowsClockwise size={16} /> {sync.isPending ? "Syncing…" : "Sync mail"}
        </Button>
        <Button variant="secondary" size="sm" className="h-11 whitespace-nowrap px-2 text-small" onClick={() => setPasting(true)}>
          <ChatText size={16} /> Paste SMS
        </Button>
        <Button variant="secondary" size="sm" className="h-11 whitespace-nowrap px-2 text-small" onClick={() => fileRef.current?.click()}>
          <UploadSimple size={16} /> .eml
        </Button>
        <input ref={fileRef} type="file" accept=".eml,message/rfc822" className="hidden" onChange={(e) => (e.target.files?.[0] && upload.mutate(e.target.files[0]), (e.target.value = ''))} />
      </div>
      {msg && (
        <div className="mt-3">
          <Notice tone="neutral">{msg}</Notice>
        </div>
      )}
      <ErrorText error={sync.error ?? upload.error} />

      <Section title="All messages">
        <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
          <Chip active={filter === ''} onClick={() => setFilter('')}>
            All
          </Chip>
          {(Object.keys(tone) as EmailStatus[]).map((s) => (
            <Chip key={s} active={filter === s} onClick={() => setFilter(s)}>
              {label(s)}
            </Chip>
          ))}
        </div>
        {all.data?.length === 0 ? (
          <Empty icon={EnvelopeSimple} title="No emails here">
            Forward bank alerts to your tracking mailbox, set up SMS forwarding in Settings, or paste an SMS.
          </Empty>
        ) : (
          <EmailList items={all.data ?? []} onOpen={setOpen} />
        )}
      </Section>

      <SmsPasteSheet open={pasting} onClose={() => setPasting(false)} initialText={shared} />
      <Sheet view open={open != null} onClose={() => setOpen(null)} title="Message">
        {open != null && <EmailView id={open} onDone={() => setOpen(null)} />}
      </Sheet>
    </Page>
  )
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
              <span className="truncate text-label font-semibold">{e.subject || '(no subject)'}</span>
              <Badge tone={tone[e.status]}>{label(e.status)}</Badge>
            </span>
            <span className="ink-2 block truncate text-caption">
              {e.channel === 'SMS' && e.bodyText ? e.bodyText.replace(/\s+/g, ' ') : e.fromAddress} · {dateTime(e.receivedAt)}
            </span>
            {e.note && <span className="mt-1 block text-caption text-attention">{e.note}</span>}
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
  if (!e.data) return null
  const sms = e.data.channel === 'SMS'
  const bill = e.data.parser === 'card-bill'
  const teachable = !bill && e.data.status !== 'STATEMENT'
  const pending = e.data.status === 'NEEDS_REVIEW' || e.data.status === 'ERROR' || e.data.status === 'IGNORED'
  return (
    <div className="space-y-4">
      <div>
        <p className="font-semibold">{e.data.subject}</p>
        <p className="ink-2 text-caption">
          {e.data.fromAddress} · {dateTime(e.data.receivedAt)}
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
      {!teaching && <pre className="max-h-[45dvh] overflow-auto whitespace-pre-wrap rounded-card bg-surface-2 p-3 font-mono text-micro leading-relaxed">{e.data.bodyText}</pre>}
      {taught && (
        <Notice tone="positive">
          {taught.txnId ? 'Recorded.' : 'Already recorded.'}
          {taught.learnedFormat && taught.mergedFormat
            ? ' Combined it with a similar message it already knew, so both wordings are read from now on.'
            : taught.learnedFormat
            ? ' Learned how this message is worded, so the next one like it is read automatically.'
            : taught.conflicts > 0
              ? ` Didn't learn this wording: it would change how ${taught.conflicts} message${taught.conflicts > 1 ? 's' : ''} you taught earlier ${taught.conflicts > 1 ? 'are' : 'is'} read.`
              : ' The amount isn\'t in the text, so there was nothing to learn from it.'}
          {taught.learnedAccount ? ' Remembered which account it belongs to.' : ''}
          {taught.category
            ? taught.categoryByWording
              ? ` Filed under ${taught.category}; messages worded like this will be too.`
              : ` Filed under ${taught.category}.`
            : ''}
          {taught.pausedFormat ? ' The wording that misread it was corrected too often, so it\'s paused (Settings → What it learned).' : ''}
          {taught.alsoFixed > 0 ? ` ${taught.alsoFixed} other waiting message${taught.alsoFixed > 1 ? 's were' : ' was'} recorded too.` : ''}
        </Notice>
      )}
      {bill && <Link className="link tap flex items-center" to="/accounts">Check Accounts & cards</Link>}
      <ErrorText error={dismiss.error ?? reprocess.error ?? skip.error ?? trust.error} />
      {teachable && teaching && <TeachForm id={id} onDone={(r) => (setTaught(r), setTeaching(false))} />}
      {teachable && !teaching && !taught && !trust.data && e.data.hold !== 'UNKNOWN_SENDER' && (
        <Button variant={pending ? 'primary' : 'secondary'} className="w-full" onClick={() => setTeaching(true)}>
          <GraduationCap size={18} /> {e.data.status === 'PARSED' ? 'This was read wrong' : 'Tell me what this is'}
        </Button>
      )}
      {e.data.status === 'PARSED' && !teaching && !taught && !skip.data && (
        <Confirm ask="Remove its transaction and skip messages worded like this?" yes="Remove" busy={skip.isPending} onYes={() => skip.mutate(undefined)}>
          {(ask) => (
            <button className="ink-2 w-full text-center text-label font-medium" onClick={ask}>
              This isn't a transaction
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
        <Button className="w-full" disabled={trust.isPending} onClick={() => trust.mutate(undefined)}>
          <ShieldCheck size={18} /> Trust {e.data.senderDomain}
        </Button>
      )}
      {pending && !teaching && !taught && !trust.data && (
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => reprocess.mutate(undefined)}>
            Try again
          </Button>
          {bill && e.data.status !== 'IGNORED' && (
            <Button variant="secondary" className="flex-1" disabled={dismiss.isPending} onClick={() => dismiss.mutate(undefined)}>
              Dismiss this alert
            </Button>
          )}
          {!bill && e.data.status !== 'IGNORED' && !skip.data && (
            <Button variant="secondary" className="flex-1" disabled={skip.isPending} onClick={() => skip.mutate(undefined)}>
              Not a transaction
            </Button>
          )}
        </div>
      )}
      {teachable && <p className="ink-3 text-caption">
        {sms
          ? 'Correcting an SMS teaches the app: it remembers the wording and the account, and re-checks everything else waiting for you.'
          : 'Correcting an email teaches the app how it\'s worded, so the next alert like it is read automatically. Its sender is trusted from then on.'}
      </p>}
    </div>
  )
}

