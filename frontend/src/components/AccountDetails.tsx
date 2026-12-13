import { PencilSimple, Receipt, SlidersHorizontal } from '@phosphor-icons/react'
import type { Account } from '../api'
import { money } from '../format'
import { DueSummary } from './DueSummary'
import { Button, List, MoreRow } from './ui'

export type AccountScreen = 'details' | 'edit' | 'adjust' | 'payment' | 'statement'

export function AccountDetails({ account, onSelect }: {
  account: Account
  onSelect: (screen: AccountScreen) => void
}) {
  const { card, archived } = account
  const credit = card && account.balance < 0
  const label = credit ? 'Credit balance' : card ? 'Outstanding' : 'Balance'
  return (
    <div className="space-y-5">
      <div className="text-center">
        <h2 className="text-title font-semibold wrap-anywhere">{account.name}</h2>
        {account.last4 && <p className="ink-2 text-small">•• {account.last4}</p>}
        <p className="ink-2 mt-4 text-small">{label}</p>
        <p className="display text-heading wrap-anywhere">{money(credit ? -account.balance : account.balance)}</p>
      </div>
      {card && !archived && (
        <div className="rounded-box bg-surface-2 p-4">
          <DueSummary card={card} />
          <Button className="mt-2 w-full" variant={card.remainingDue ? 'primary' : 'ghost'} onClick={() => onSelect('payment')}>
            Record payment
          </Button>
        </div>
      )}
      <List>
        {!archived && (
          <MoreRow icon={SlidersHorizontal} onClick={() => onSelect('adjust')}>
            {card ? 'Adjust outstanding' : 'Adjust balance'}
          </MoreRow>
        )}
        {card && !archived && <MoreRow icon={Receipt} onClick={() => onSelect('statement')}>Edit bill</MoreRow>}
        <MoreRow icon={PencilSimple} onClick={() => onSelect('edit')}>Edit account</MoreRow>
      </List>
    </div>
  )
}
