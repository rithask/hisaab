import { useQuery } from '@tanstack/react-query'
import { Bank, Check, CreditCard, Wallet } from '@phosphor-icons/react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, type AccountType, type Settings } from '../api'
import AccountForm from '../components/AccountForm'
import { Button, Card, cx, ErrorText, Field, Input, List, PageHeader, Sheet, Page, IconBadge } from '../components/ui'
import { money } from '../format'
import { useAccounts, useMoneyMutation } from '../hooks'

/** First run: start from current balances, no history import needed. */
export default function Setup() {
  const nav = useNavigate()
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api<Settings>('/settings') })
  const accounts = useAccounts()
  const [step, setStep] = useState(0)
  const [owner, setOwner] = useState<string | null>(null)
  const [adding, setAdding] = useState<AccountType | null>(null)
  const name = owner ?? settings.data?.ownerName ?? ''
  const saveOwner = useMoneyMutation('preferences', () => api('/settings', { method: 'PUT', body: { ownerName: name } }), () => setStep(1))

  return (
    <Page>
      <PageHeader up={{ to: '/', label: 'Home' }} title="Setup" />
      <div className="mb-5 flex gap-2">
        {[0, 1, 2].map((i) => (
          <span key={i} className={cx('h-1.5 flex-1 rounded-full transition-colors duration-base', i <= step ? 'bg-ink' : 'bg-line-strong')} />
        ))}
      </div>
      {step === 0 && (
        <Card className="anim-pop space-y-4 p-5">
          <div>
            <p className="text-subheading font-semibold">Your name</p>
            <p className="ink-2 mt-1 text-label">Helps recognise transfers between your accounts.</p>
          </div>
          <Field label="Name on bank accounts (optional)">
            <Input autoFocus value={name} onChange={(e) => setOwner(e.target.value)} placeholder="ARJUN RAVI K" />
          </Field>
          <ErrorText error={saveOwner.error} />
          <Button className="w-full" disabled={saveOwner.isPending} onClick={() => (name.trim() ? saveOwner.mutate(undefined) : setStep(1))}>
            {name.trim() ? 'Continue' : 'Skip'}
          </Button>
        </Card>
      )}
      {step === 1 && (
        <div className="anim-pop">
          <p className="text-subheading font-semibold">Add your accounts</p>
          <p className="ink-2 mb-4 mt-1 text-label">Enter today’s balance or card outstanding.</p>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['BANK', Bank, 'Bank'],
                ['CREDIT_CARD', CreditCard, 'Card'],
                ['CASH', Wallet, 'Cash'],
              ] as const
            ).map(([t, Icon, l]) => (
              <button key={t} onClick={() => setAdding(t)} className="surface pressable flex flex-col items-center gap-2 rounded-box py-4 text-small font-semibold">
                <IconBadge icon={Icon} tone="accent" />
                {l}
              </button>
            ))}
          </div>
          {(accounts.data ?? []).length > 0 && (
            <List className="mt-4">
              {accounts.data!.map((a) => (
                <div key={a.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full accent-fill">
                    <Check size={15} />
                  </span>
                  <span className="flex-1 font-semibold">{a.name}</span>
                  <span className="tabular text-label">{money(a.balance)}</span>
                </div>
              ))}
            </List>
          )}
          <Button className="mt-6 w-full" disabled={!accounts.data?.length} onClick={() => setStep(2)}>
            Continue
          </Button>
        </div>
      )}
      {step === 2 && (
        <div className="anim-pop space-y-4">
          <h2 className="text-subheading font-semibold">Bank alerts (optional)</h2>
          <p className="ink-2 text-label">Import transactions from alerts or add them by hand.</p>
          <Button className="w-full" variant="secondary" onClick={() => nav('/settings/mail')}>Mail &amp; SMS</Button>
          <Button className="w-full" onClick={() => nav('/')}>Go to Home</Button>
        </div>
      )}
      <Sheet open={!!adding} onClose={() => setAdding(null)} title="Add account">
        {adding && <AccountForm key={adding} presetType={adding} onDone={() => setAdding(null)} />}
      </Sheet>
    </Page>
  )
}
