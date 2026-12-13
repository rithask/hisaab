import type { Txn } from '../api'
import { dateTime, time, joinNames, money } from '../format'
import { txnIcon } from '../icons'
import { Amount, cx, IconBadge } from './ui'

/**
 * What a payment that isn't spending or income is, in place of a category: money I lent, or a repayment either
 * way. Null when it's (partly) mine and so has, or needs, a category.
 */
export function settledLabel(t: Txn): string | null {
  if (t.transfer || t.paidBy) return null
  if (t.lentTo?.length) return `Lent to ${joinNames(t.lentTo)}`
  if (t.category) return null
  if (t.paidBackBy?.length) return `Paid back by ${joinNames(t.paidBackBy)}`
  if (t.paidBackTo?.length) return `Paid back to ${joinNames(t.paidBackTo)}`
  return null
}

export default function TxnRow({ t, onClick, showDate }: { t: Txn; onClick: () => void; showDate?: boolean }) {
  const title = t.counterparty ?? t.description ?? (t.direction === 'CREDIT' ? 'Money received' : 'Payment')
  const account = t.paidBy ? `Paid by ${t.paidBy.name}` : t.account?.name
  const partial = !t.transfer && t.myAmount != null && t.myAmount > 0 && t.myAmount < t.amount
  const Icon = txnIcon(t)
  const color = t.transfer ? 'var(--ink-3)' : (t.category?.color ?? (t.direction === 'CREDIT' ? 'var(--positive)' : 'var(--ink-3)'))
  const sub =
    t.source === 'ADJUSTMENT'
      ? 'Balance correction'
      : t.transfer
        ? `Between my accounts${t.linkedAccount ? ` · ${t.linkedAccount.name}` : ''}`
        : (settledLabel(t) ?? t.category?.name ?? 'No category')
  return (
    <button onClick={onClick} className={cx('flex w-full items-center gap-3 px-4 py-3 text-left row', t.transfer && 'opacity-60')}>
      <IconBadge icon={Icon} color={color} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 wrap-anywhere text-body font-medium">{title}</span>
        <span className="ink-2 block wrap-anywhere text-small">
          {sub}
          {account && ` · ${account}`}
        </span>
        {partial && (
          <span className="block text-small text-accent">
            {t.sharedAmount ? 'Your share' : t.direction === 'CREDIT' ? 'Income' : 'Spent'} {money(t.myAmount)}
          </span>
        )}
      </span>
      <span className="shrink-0 text-right">
        <Amount value={t.amount} direction={t.direction} muted={t.transfer} className="block text-body" />
        <span className="ink-3 flex items-center justify-end gap-1 text-caption">
          {t.amountEstimated ? <span className="text-attention">≈{t.originalCurrency} ·</span> : null}
          {showDate ? dateTime(t.occurredAt) : time(t.occurredAt)}
        </span>
      </span>
    </button>
  )
}
