import type { SubscriptionAlert, UnusualItem, UnusualReason } from './api'
import { count, money0, moneyAuto, shortDate, time } from './format'

export const per = (every: string) => ({ 'Every week': 'a week', 'Every month': 'a month', 'Every 3 months': 'every 3 months', 'Every year': 'a year' })[every] ?? every.toLowerCase()

/** The sentence for an alert. Shared with Home. */
export function alertText(a: SubscriptionAlert): { title: string; detail: string } {
  switch (a.kind) {
    case 'PRICE_UP': {
      const pct = Math.round(((a.amount - a.previous!) / a.previous!) * 100)
      return { title: `${a.name} went up ${pct}%`, detail: `${moneyAuto(a.previous)} → ${moneyAuto(a.amount)} from ${shortDate(a.day)}. That's about ${money0(a.perYear)} more a year.` }
    }
    case 'PRICE_DOWN':
      return { title: `${a.name} got cheaper`, detail: `${moneyAuto(a.previous)} → ${moneyAuto(a.amount)} from ${shortDate(a.day)}.` }
    case 'DOUBLE': {
      const same = a.day === a.otherDay
      const where = a.account && a.otherAccount && a.account !== a.otherAccount ? `, from ${a.otherAccount} and ${a.account}` : ''
      return {
        title: `${a.name} charged twice`,
        detail: `${moneyAuto(a.amount)} ${same ? `twice on ${shortDate(a.day)}` : `on ${shortDate(a.otherDay!)} and again on ${shortDate(a.day)}`}${where}. If one is a mistake, ask them for a refund.`,
      }
    }
    case 'NEW':
      return { title: `New: ${a.name}`, detail: `${moneyAuto(a.amount)} ${per(a.every)} since ${shortDate(a.otherDay!)}. If it started as a free trial, you're paying for it now.` }
    case 'STOPPED':
      return { title: `${a.name} wasn't charged`, detail: `Expected around ${shortDate(a.day)}. Cancelled, or paid from an account the app doesn't see?` }
  }
}

/** Why a payment was flagged, in words. */
export function reasonText(r: UnusualReason, item: UnusualItem): string {
  switch (r.kind) {
    case 'ADJUSTMENT':
      return 'A later import may explain this adjustment. Compare the two before undoing it.'
    case 'ALLOCATION':
      return 'Shares or repayments conflict with this payment. Check the amounts or undo the transfer.'
    case 'TRANSFER':
      return 'The two sides of this transfer disagree. Check both entries before correcting them.'
    case 'STATEMENT':
      return 'This entry differs from its imported statement. Check the account, date and amount.'
    case 'DOUBLE_CHARGE':
      return r.minutesApart ? `Possible duplicate · ${r.minutesApart} min apart` : 'Possible duplicate · same payee and amount'
    case 'BIG_FOR_MERCHANT':
      return `Higher than usual · typically ${moneyAuto(r.typical)} (${count(r.timesBefore ?? 0)} payments).`
    case 'NEW_PAYEE_BIG':
      return 'Large first payment to this payee.'
    case 'FOREIGN':
      return `Charged in ${r.currency}${r.originalAmount != null ? ` (${new Intl.NumberFormat('en-IN', { style: 'currency', currency: r.currency ?? 'USD' }).format(r.originalAmount)})` : ''}. Expect a forex markup on the bill.`
    case 'LATE_NIGHT':
      return `Paid at ${time(item.at)}, late at night. Was this you?`
  }
}
