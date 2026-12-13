// A ledger change can affect balances, personal shares, imported records and inferred bills.
const affected = {
  ledger: ['accounts', 'balance', 'alerts', 'dashboard', 'home-review', 'transaction', 'transactions', 'categories', 'rules',
    'reports', 'reports-monthly', 'review', 'networth', 'people', 'person', 'repayments', 'settlements', 'split', 'budgets',
    'card-payment', 'card-payments', 'open-payments', 'refund', 'bills', 'subscriptions', 'unusual',
    'email', 'emails', 'inbox', 'sms-learned', 'sms-preview', 'statements', 'statement-imports'],
  prices: ['holdings', 'networth', 'dashboard', 'review'],
  budgets: ['budgets', 'home-review'],
  watch: ['bills', 'subscriptions', 'unusual', 'home-review'],
  preferences: ['settings', 'home-review', 'backups', 'budgets', 'api-tokens'],
  tokens: ['api-tokens'],
  identity: ['oidc-link', 'auth-options', 'pending-link'],
  backup: ['backups', 'home-review'],
  learned: ['sms-learned', 'sms-preview', 'email', 'emails', 'inbox'],
}

export type Change = keyof typeof affected | 'bulk'

export function needsRefresh(change: Change, key: unknown) {
  if (change === 'bulk') return key !== 'me' && key !== 'logout'
  return affected[change].includes(String(key))
}
