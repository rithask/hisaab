import type { CardInfo } from '../api'
import { money, moneyAuto, shortDate } from '../format'
import { DetailAction, cx } from './ui'

function dueDateLabel(card: CardInfo) {
  if (!card.dueDate) return ''
  if (card.daysToDue < 0) return `overdue since ${shortDate(card.dueDate)}`
  if (card.daysToDue === 0) return 'due today'
  if (card.daysToDue === 1) return 'due tomorrow'
  return `due ${shortDate(card.dueDate)}`
}

export function BillStatus({ card, detailed = false }: { card: CardInfo; detailed?: boolean }) {
  const { remainingDue, statementSource, dueDate, daysToDue } = card
  const estimated = statementSource === 'Estimated'
  if (remainingDue == null) return <span className="ink-2">Bill amount unknown{dueDate && ` · ${dueDateLabel(card)}`}</span>
  if (remainingDue === 0) {
    if (estimated) return <span className="ink-2">Estimated due {moneyAuto(0)}</span>
    return card.statementAmount ? <span className="text-positive">Bill paid</span> : <span className="ink-2">No dues</span>
  }
  const timing = dueDateLabel(card)
  const amount = moneyAuto(remainingDue)
  const partial = (card.paidSinceStatement ?? 0) > 0
  const status = partial ? `remaining${timing ? ' · ' + timing : ''}` : timing || 'due'
  return (
    <span className={cx('block wrap-anywhere', dueDate && daysToDue < 0 ? 'text-negative' : dueDate && daysToDue <= 3 ? 'text-attention' : 'ink-2')}>
      {detailed
        ? `${estimated ? 'Estimated due' : 'Remaining due'} · ${amount}${timing ? ' · ' + timing : ''}`
        : `${estimated ? 'Est. ' : ''}${amount} ${status}`}
      {remainingDue > card.outstanding && <span className="block text-attention">Due exceeds outstanding. Check credits.</span>}
    </span>
  )
}

export function DueSummary({ card }: { card: CardInfo }) {
  return (
    <div className="text-small">
      <div className="font-semibold">
        <BillStatus card={card} detailed />
      </div>
      {card.remainingDue != null && (
        <DetailAction title="Bill breakdown">
          <dl className="space-y-1 tabular">
            {card.lastStatement && (
              <div className="flex flex-wrap justify-between gap-x-2">
                <dt>Statement date</dt>
                <dd>{shortDate(card.lastStatement)}</dd>
              </div>
            )}
            <div className="flex flex-wrap justify-between gap-x-2">
              <dt>{card.statementSource === 'Notified' ? 'Bill from alert' : `${card.statementSource} bill`}</dt>
              <dd>{money(card.statementAmount)}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-x-2">
              <dt>Payments &amp; credits</dt>
              <dd>{money(card.paidSinceStatement)}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-x-2">
              <dt>Unbilled purchases</dt>
              <dd>{money(card.spentThisCycle)}</dd>
            </div>
            {card.minimumDue != null && (
              <div className="flex flex-wrap justify-between gap-x-2">
                <dt>Original minimum due</dt>
                <dd>{money(card.minimumDue)}</dd>
              </div>
            )}
            {card.nextStatement && (
              <div className="flex justify-between">
                <dt>Next statement</dt>
                <dd>{shortDate(card.nextStatement)}</dd>
              </div>
            )}
          </dl>
        </DetailAction>
      )}
    </div>
  )
}
