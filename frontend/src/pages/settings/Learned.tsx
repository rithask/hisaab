import { useQuery } from '@tanstack/react-query'
import { X } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { api, type Learned } from '../../api'
import { DetailAction, Card, Confirm, ErrorText, FieldLabel, IconButton, TextButton } from '../../components/ui'
import { dateTime, plural, shortDate } from '../../format'
import { useMoneyMutation } from '../../hooks'

type Format = Learned['formats'][number]

/**
 * Everything the app has picked up from my corrections, each with a way to make it forget a mistake: message
 * wordings, payee names, and the email senders it trusts.
 */
export function LearnedCard() {
  const learned = useQuery({ queryKey: ['sms-learned'], queryFn: () => api<Learned>('/sms/learned') })
  const l = learned.data
  return (
    <Card className="p-5">
      <ErrorText error={learned.error} />
      {l && (
        <div className="space-y-5">
          <p className="ink-2 text-small">
            {plural(l.formats.length, 'format')} · {plural(l.payees.length, 'payee')} · {plural(l.senders, 'SMS sender')}
          </p>
          {l.formats.length === 0 && l.payees.length === 0 && (
            <p className="text-label">Correct a message or rename a payee to teach Hisaab.</p>
          )}
          {l.formats.length > 0 && <Formats formats={l.formats} />}
          {l.payees.length > 0 && <Payees payees={l.payees} />}
          <EmailSenders trusted={l.trustedDomains} banks={l.bankDomains} />
        </div>
      )}
    </Card>
  )
}

/** One thing it learned, with an ✕ that asks before it forgets. */
function ForgetRow({ ask, yes, label, busy, onForget, children, className }: { ask: string; yes: string; label: string; busy: boolean; onForget: () => void; children: ReactNode; className?: string }) {
  return (
    <li className={className ?? 'flex items-center gap-2 rounded-box bg-surface-2 px-3 py-2.5 text-small'}>
      <Confirm ask={ask} yes={yes} busy={busy} onYes={onForget}>
        {(confirm) => (
          <>
            {children}
            <IconButton icon={X} label={label} size="xs" variant="plain" onClick={confirm} />
          </>
        )}
      </Confirm>
    </li>
  )
}

function Formats({ formats }: { formats: Format[] }) {
  const forget = useMoneyMutation('learned', (id: number) => api(`/sms/formats/${id}`, { method: 'DELETE' }))
  const resume = useMoneyMutation('learned', (id: number) => api(`/sms/formats/${id}/resume`, { method: 'POST' }))
  return (
    <section>
      <ErrorText error={forget.error ?? resume.error} />
      <FieldLabel>Message formats</FieldLabel>
      <ul className="space-y-2">
        {formats.map((f) => (
          <ForgetRow key={f.id} ask="Forget this wording?" yes="Forget" label="Forget this wording" busy={forget.isPending} onForget={() => forget.mutate(f.id)} className="flex items-start gap-2 rounded-box bg-surface-2 p-3">
            <div className="min-w-0 flex-1">
              <p className="break-words font-mono text-micro leading-relaxed">{f.skeleton}</p>
              <p className="ink-3 mt-1 text-micro">{formatDetails(f)}</p>
              {f.paused && (
                <p className="mt-1.5 flex items-center gap-2 text-micro text-attention">
                  Paused after corrections. Messages wait for review.
                  <TextButton disabled={resume.isPending} onClick={() => resume.mutate(f.id)}>Resume</TextButton>
                </p>
              )}
            </div>
          </ForgetRow>
        ))}
      </ul>
    </section>
  )
}

/** "Learned automatically · Email · HDFC · money out · used 4 times · last 3 Dec, 9:10 am · corrected once" */
function formatDetails(f: Format) {
  return [
    f.auto && 'Learned automatically',
    f.channel === 'EMAIL' && 'Email',
    f.kind === 'SKIP' ? 'not a transaction' : `${f.institution} · ${f.direction === 'DEBIT' ? 'money out' : 'money in'}`,
    `used ${plural(f.hits, 'time')}`,
    f.lastUsedAt && `last ${dateTime(f.lastUsedAt)}`,
    f.corrections > 0 && `corrected ${f.corrections === 1 ? 'once' : `${f.corrections} times`}`,
  ]
    .filter(Boolean)
    .join(' · ')
}

function Payees({ payees }: { payees: Learned['payees'] }) {
  const forget = useMoneyMutation('learned', (id: number) => api(`/sms/payees/${id}`, { method: 'DELETE' }))
  return (
    <section>
      <ErrorText error={forget.error} />
      <FieldLabel>Payee names</FieldLabel>
      <ul className="space-y-2">
        {payees.map((p) => (
          <ForgetRow key={p.id} ask="Forget this name?" yes="Forget" label="Forget this name" busy={forget.isPending} onForget={() => forget.mutate(p.id)}>
            <span className="ink-2 min-w-0 flex-1 truncate font-mono text-micro uppercase">{p.rawKey}</span>
            <span className="ink-3">→</span>
            <span className="min-w-0 flex-1 truncate font-medium">{p.displayName}</span>
          </ForgetRow>
        ))}
      </ul>
    </section>
  )
}

/** Who may send transaction alerts: each bank's own addresses (built in), then the senders I trusted. */
function EmailSenders({ trusted, banks }: { trusted: Learned['trustedDomains']; banks: Learned['bankDomains'] }) {
  const untrust = useMoneyMutation('learned', (domain: string) => api(`/trusted-senders/${encodeURIComponent(domain)}`, { method: 'DELETE' }))
  return (
    <section>
      <FieldLabel>Trusted email senders</FieldLabel>
      <DetailAction title="Always trusted banks">
        <ul className="divide-y divide-line rounded-box bg-surface-2 px-3">
          {banks.map((b) => (
            <li key={b.institution} className="py-2.5 text-small">
              <p className="font-medium">{b.name}</p>
              <p className="ink-2 mt-0.5 break-words text-caption">{b.domains.join(' · ')}</p>
            </li>
          ))}
        </ul>
      </DetailAction>
      <ErrorText error={untrust.error} />
      {trusted.length > 0 && (
        <ul className="mt-3 space-y-2">
          {trusted.map((t) => (
            <ForgetRow key={t.domain} ask={`Stop trusting ${t.domain}? Its alerts will wait for review.`} yes="Stop trusting" label={`Stop trusting ${t.domain}`} busy={untrust.isPending} onForget={() => untrust.mutate(t.domain)}>
              <span className="min-w-0 flex-1 truncate font-medium">{t.domain}</span>
              {t.since && <span className="ink-3 shrink-0 text-micro">trusted {shortDate(t.since)}</span>}
            </ForgetRow>
          ))}
        </ul>
      )}
      {trusted.length > 0 && <p className="ink-3 mt-2 text-caption">Removing trust keeps past transactions.</p>}
    </section>
  )
}
