import { Bank, CaretRight, CreditCard, Wallet } from '@phosphor-icons/react'
import type { Account, CardInfo } from '../api'
import { moneyAuto, percent } from '../format'
import { BillStatus } from './DueSummary'
import { IconBadge, Meter } from './ui'

const icons = { BANK: Bank, CASH: Wallet, CREDIT_CARD: CreditCard }

export function AccountRow({ account, onOpen }: { account: Account; onOpen: () => void }) {
  const { type, balance, card, archived } = account
  const credit = type === 'CREDIT_CARD' && balance < 0
  return (
    <button type="button" onClick={onOpen} className="row block w-full px-4 py-3 text-left">
      <span className="flex items-center gap-3">
        <IconBadge icon={icons[type]} />
        <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2">
          <span className="min-w-0 text-body font-medium wrap-anywhere">
            {account.name}
            {account.last4 && <span className="ink-2 block text-small font-normal">•• {account.last4}</span>}
          </span>
          <span className="tabular text-body font-semibold wrap-anywhere">
            {credit ? `${moneyAuto(-balance)} credit` : moneyAuto(balance)}
          </span>
        </span>
        <CaretRight className="ink-3 shrink-0" size={16} />
      </span>
      {card && !archived && (
        <div className="mt-2 text-small">
          <BillStatus card={card} />
          <CreditUsage card={card} />
        </div>
      )}
    </button>
  )
}

function CreditUsage({ card }: { card: CardInfo }) {
  if (card.creditLimit == null || card.utilizationPct == null || card.available == null) return null
  const used = Math.max(0, card.utilizationPct)
  return (
    <>
      <Meter pct={used} status className="mt-2" />
      <span className="ink-2 mt-1 flex flex-wrap justify-between gap-x-2 text-caption tabular">
        <span>{percent(used, Number.isInteger(used) ? 0 : 1)} of limit used</span>
        {card.available < 0
          ? <span className="text-negative">{moneyAuto(-card.available)} over limit</span>
          : <span>{moneyAuto(card.available)} available</span>}
      </span>
    </>
  )
}
