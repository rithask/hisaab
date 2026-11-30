import { Bank, CreditCard, Wallet } from '@phosphor-icons/react'
import type { Account, Category } from '../api'
import { money0 } from '../format'
import { categoryIcon } from '../icons'
import type { DropdownOption } from './ui'

// Accounts and categories as dropdown choices, drawn the same way wherever one is picked (adding a payment,
// filtering Activity).

/** Each account with its icon, last digits and balance; cards first, under their own heading. */
export function accountOptions(accounts: Account[]): DropdownOption<number>[] {
  return [...accounts]
    .sort((x, y) => Number(y.type === 'CREDIT_CARD') - Number(x.type === 'CREDIT_CARD'))
    .map((a) => {
      const card = a.type === 'CREDIT_CARD'
      const Icon = card ? CreditCard : a.type === 'CASH' ? Wallet : Bank
      return {
        value: a.id,
        label: a.name,
        detail: [a.last4 && `•••• ${a.last4}`, card ? `${money0(a.balance)} to pay` : money0(a.balance)].filter(Boolean).join(' · '),
        icon: <Icon size={20} className="ink-2" />,
        group: card ? 'Cards' : 'Bank & cash',
      }
    })
}

/** Each category with its own icon in its colour. */
export function categoryOptions(categories: Category[]): DropdownOption<number>[] {
  return categories.map((c) => {
    const Icon = categoryIcon(c)
    return { value: c.id, label: c.name, icon: <Icon size={20} style={{ color: c.color }} /> }
  })
}
