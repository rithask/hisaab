import type { Account } from '../api'
import { money, shortDate } from '../format'

export function DueSummary({ card }: { card: NonNullable<Account['card']> }) {
  if (card.remainingDue == null) return <p className="ink-2 text-small">Statement amount unknown</p>
  const estimated = card.statementSource === 'Estimated'
  const overdue = card.remainingDue > 0 && card.dueDate && card.daysToDue < 0
  return (
    <div className="text-small">
      <p className={overdue ? 'font-semibold text-negative' : 'font-semibold'}>
        {estimated ? 'Estimated due' : 'Remaining due'} · {money(card.remainingDue)}
        {card.remainingDue > 0 && card.dueDate && ` · ${overdue ? 'Overdue since' : 'Due'} ${shortDate(card.dueDate)}`}
        {!estimated && !card.remainingDue && !!card.statementAmount && ' · Bill paid'}
      </p>
      {card.remainingDue > card.outstanding && card.remainingDue > 0 && (
        <p className="text-attention">Due exceeds outstanding. Check for missing credits.</p>
      )}
      <details className="ink-2">
        <summary className="pressable cursor-pointer py-3 font-medium text-accent">Bill breakdown</summary>
        <dl className="space-y-1 tabular">
          <div className="flex flex-wrap justify-between gap-x-2">
            <dt>{card.statementSource === 'Notified' ? 'Bill from alert' : `${card.statementSource} bill`}</dt>
            <dd>{money(card.statementAmount)}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-2"><dt>Payments &amp; credits</dt><dd>{money(card.paidSinceStatement)}</dd></div>
          <div className="flex flex-wrap justify-between gap-x-2"><dt>Unbilled purchases</dt><dd>{money(card.spentThisCycle)}</dd></div>
          {card.minimumDue != null && <div className="flex flex-wrap justify-between gap-x-2"><dt>Original minimum due</dt><dd>{money(card.minimumDue)}</dd></div>}
          {card.nextStatement && <div className="flex justify-between"><dt>Next statement</dt><dd>{shortDate(card.nextStatement)}</dd></div>}
        </dl>
      </details>
    </div>
  )
}
