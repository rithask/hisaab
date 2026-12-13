import { PencilSimple, SlidersHorizontal } from '@phosphor-icons/react'
import type { Account } from '../api'
import { money } from '../format'
import { CardActions } from './CardActions'
import { List, MoreRow } from './ui'

export function AccountDetails({ account, onEdit, onAdjust }: {
  account: Account
  onEdit: () => void
  onAdjust: () => void
}) {
  const credit = account.card && account.balance < 0
  const label = credit ? 'Credit balance' : account.card ? 'Outstanding' : 'Balance'
  return (
    <div className="space-y-5">
      <div className="text-center">
        <h2 className="text-title font-semibold wrap-anywhere">{account.name}</h2>
        {account.last4 && <p className="ink-2 text-small">•• {account.last4}</p>}
        <p className="ink-2 mt-4 text-small">{label}</p>
        <p className="display text-heading wrap-anywhere">{money(credit ? -account.balance : account.balance)}</p>
      </div>
      {!account.archived && account.card && <CardActions account={account} onAdjust={onAdjust} />}
      <List>
        {!account.archived && !account.card && <MoreRow icon={SlidersHorizontal} onClick={onAdjust}>Adjust balance</MoreRow>}
        <MoreRow icon={PencilSimple} onClick={onEdit}>Edit account</MoreRow>
      </List>
    </div>
  )
}
