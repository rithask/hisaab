export class ApiError extends Error {
  status: number
  code?: string
  constructor(status: number, message: string, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

type Opts = { signal?: AbortSignal; method?: string; body?: unknown; form?: FormData }

export async function api<T = unknown>(path: string, opts: Opts = {}): Promise<T> {
  const init: RequestInit = { signal: opts.signal, method: opts.method ?? (opts.body || opts.form ? 'POST' : 'GET'), credentials: 'same-origin' }
  if (!navigator.onLine && init.method !== 'GET') throw new ApiError(0, "You're offline. Reconnect before saving.")
  if (opts.form) init.body = opts.form
  else if (opts.body !== undefined) {
    init.body = JSON.stringify(opts.body)
    init.headers = { 'Content-Type': 'application/json' }
  }
  let res: Response
  try {
    res = await fetch('/api' + path, init)
  } catch {
    opts.signal?.throwIfAborted()
    // No connection (or the server is down). Reads may still come from the copy the app saved for offline use.
    throw new ApiError(0, navigator.onLine ? "Can't reach the server. Try again in a moment." : "You're offline. Try again when you're connected.")
  }
  if (res.status === 401 && path !== '/auth/login') window.dispatchEvent(new Event('hisaab:unauthorized'))
  const text = await res.text()
  const data = text ? safeJson(text) : null
  if (!res.ok) {
    const e = data as { error?: string; code?: string } | null
    throw new ApiError(res.status, e?.error ?? `Request failed (${res.status})`, e?.code)
  }
  return data as T
}

function safeJson(t: string): unknown {
  try {
    return JSON.parse(t)
  } catch {
    return t
  }
}

export const qs = (params: Record<string, string | number | boolean | undefined | null>) => {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v))
  const s = p.toString()
  return s ? '?' + s : ''
}

// ---- types (mirror the backend DTOs) ---------------------------------------------------------------

export type AccountType = 'BANK' | 'CREDIT_CARD' | 'CASH'
export type Institution = 'HDFC' | 'AXIS' | 'SBI' | 'CANARA' | 'ICICI' | 'OTHER'
export type CardPaymentMatch = {
  id: number
  direction: Direction
  occurredAt: string
  counterparty: string | null
  linked: boolean
}

export type Direction = 'DEBIT' | 'CREDIT'

export interface CardBill {
  date: string
  total: number
  due: string | null
  minimum: number | null
  source: string
}

export interface CardInfo {
  creditLimit?: number
  outstanding: number
  available?: number
  utilizationPct?: number
  lastStatement?: string
  nextStatement?: string
  dueDate?: string
  daysToDue: number
  spentThisCycle?: number
  paidSinceStatement?: number
  statementAmount?: number
  statementSource?: 'Notified' | 'Imported' | 'Estimated' | 'Confirmed'
  remainingDue?: number
  minimumDue?: number
}

export interface Account {
  id: number
  name: string
  type: AccountType
  institution: Institution
  last4?: string
  openingBalance: number
  openingDate: string
  archived: boolean
  balance: number
  statementDay?: number
  dueDay?: number
  card?: CardInfo
}

export interface AccountRef {
  id: number
  name: string
  type: AccountType
  institution: Institution
  last4?: string
}

export interface Category {
  id: number
  name: string
  kind: 'EXPENSE' | 'INCOME'
  color: string
}

export interface Txn {
  id: number
  /** null when someone else paid (see paidBy) */
  account: AccountRef | null
  direction: Direction
  amount: number
  originalAmount?: number
  originalCurrency?: string
  amountEstimated: boolean
  occurredAt: string
  counterparty?: string
  description?: string
  referenceNo?: string
  reportedBalance?: number
  category?: Category
  tags: string[]
  notes?: string
  source: 'EMAIL' | 'SMS' | 'STATEMENT' | 'MANUAL' | 'ADJUSTMENT' | 'PERSON' | 'TRANSFER'
  rawEmailId?: number
  transfer: boolean
  linkedTxnId?: number
  linkedAccount?: AccountRef
  sharedAmount?: number
  /** the app chose the category from what it learned; I haven't confirmed it */
  categorySuggested?: boolean
  /** name of the API token that added it, when an app did */
  addedBy?: string
  /** someone else paid; amount is my share of paidTotal */
  paidBy?: { id: number; name: string }
  paidTotal?: number
  /** what's mine of it after splits and repayments; 0 for money I lent or a repayment */
  myAmount?: number
  /** a payment that's all someone else's: money I lent them */
  lentTo?: { id: number; name: string }[]
  /** confirmed repayments on it: who paid me back (money in), whom I paid back (money out) */
  paidBackBy?: { id: number; name: string }[]
  paidBackTo?: { id: number; name: string }[]
}

export interface ActivityPage extends Omit<Page<Txn>, 'total'> {
  total?: number
  expense?: number
  income?: number
  dailyExpense?: Record<string, number>
}

export interface Page<T> {
  items: T[]
  page: number
  size: number
  total: number
  hasMore: boolean
}

export interface Share {
  id: number
  personId: number
  personName: string
  method: 'EQUAL' | 'EXACT' | 'PERCENT'
  input?: number
  amount: number
}

export interface Split {
  total: number
  othersOwe: number
  myShare: number
  shares: Share[]
}

export interface Person {
  archived: boolean
  id: number
  name: string
  upiName?: string
  phone?: string
  notes?: string
  /** their shares of what I paid for */
  owed: number
  /** what they paid me back */
  paid: number
  /** my shares of what they paid for */
  paidForMe: number
  /** what I paid them back */
  paidBack: number
  /** what they owe me; negative when I owe them */
  outstanding: number
}

export interface Settlement {
  id: number
  personId: number
  personName: string
  /** IN: they paid me back; OUT: I paid them back */
  direction: 'IN' | 'OUT'
  amount: number
  settledAt: string
  status: 'SUGGESTED' | 'CONFIRMED' | 'REJECTED'
  note?: string
  txnId?: number
  txnCounterparty?: string
}

export interface HoldingPreview {
  added: string[]
  updated: string[]
  removed: string[]
  skipped: string[]
  revision: string
}

export interface HoldingImport {
  imported: number
  removed: number
  skipped: string[]
}

export interface Holding {
  id: number
  assetType: 'STOCK' | 'MF'
  symbol: string
  exchange?: string
  name: string
  quantity: number
  avgPrice: number
  lastPrice?: number
  prevClose?: number
  priceAsOf?: string
  invested: number
  currentValue?: number
  pnl?: number
  pnlPct?: number
  dayChange?: number
}

export interface Portfolio {
  invested: number
  currentValue: number
  pnl: number
  pnlPct: number
  dayChange: number
  holdings: Holding[]
}

export interface CategoryTotal {
  categoryId?: number
  name: string
  color: string
  total: number
  count: number
}

export interface Report {
  from: string
  to: string
  income: number
  expense: number
  expenseByCategory: CategoryTotal[]
  incomeByCategory: CategoryTotal[]
  topMerchants: { name: string; total: number; count: number }[]
  topSources: { name: string; total: number; count: number }[]
  daily: { day: string; expense: number; income: number }[]
}

export interface HomeReview {
  uncategorized: Txn[]
  categories: Category[]
  unusual: Unusual
  alerts: Subscriptions['alerts']
  overBudget: Budget[]
  cardPayments: CardPaymentSuggestion[]
}

export interface Dashboard {
  totals: {
    cash: number
    cardOutstanding: number
    cardLimit: number
    investments: number
    invested: number
    receivable: number
    netWorth: number
  }
  accounts: Account[]
  expense: number
  expenseByCategory: CategoryTotal[]
  recent: Txn[]
  counts: { alerts: number; emailsToReview: number; suggestedSettlements: number; statementsToReview: number; statementsLocked: number }
}

export interface Alert {
  id: number
  type: string
  message: string
  account?: AccountRef
  txnId?: number
  expected?: number
  actual?: number
  createdAt: string
}

export type EmailStatus = 'PARSED' | 'IGNORED' | 'NEEDS_REVIEW' | 'STATEMENT' | 'DUPLICATE' | 'ERROR'

export interface Email {
  id: number
  channel?: 'EMAIL' | 'SMS'
  fromAddress?: string
  subject?: string
  receivedAt: string
  status: EmailStatus
  parser?: string
  note?: string
  bodyText?: string
  /** why an alert was held instead of recorded */
  hold?: 'UNKNOWN_SENDER' | 'UNVERIFIED_SENDER'
  senderDomain?: string
}

export interface Statement {
  id: number
  account?: AccountRef
  fileName: string
  sizeBytes: number
  periodLabel?: string
  receivedAt: string
  importStatus?: 'REVIEW' | 'IMPORTED' | 'CANCELLED' | 'NEEDS_PASSWORD' | 'UNSUPPORTED' | 'ERROR'
  importNote?: string
  fromEmail: boolean
}

export interface Rule {
  id: number
  matchType: 'MERCHANT' | 'CONTAINS'
  pattern: string
  category: Category
  source: 'SYSTEM' | 'MANUAL' | 'LEARNED'
  priority: number
  hits: number
}

export interface Settings {
  ownerName?: string
  mail: { configured: boolean; lastSync?: string; lastError?: string }
  showInvestmentsOnHome: boolean
  features: Record<Feature, boolean>
}

export type Feature = 'backups' | 'budgets' | 'data_api'

export interface Bill {
  key: string
  name: string
  accountId?: number
  account?: string
  category?: string
  categoryColor?: string
  amount: number
  amountVaries: boolean
  due: string
  daysLeft: number
  overdue: boolean
  every: string
  timesSeen: number
  lastPaid?: string
  card: boolean
}

export interface Budget {
  categoryId: number
  name: string
  color: string
  limit: number
  spent: number
  remaining: number
  pct: number
  projected: number
  status: 'OK' | 'WARN' | 'OVER'
}

export interface NetWorthPoint {
  day: string
  netWorth: number
  cash: number
  cardDues: number
  investments: number
  receivable: number
  payable: number
  estimated: boolean
}

export interface YearReview {
  year: number
  years: number[]
  income: number
  expense: number
  saved: number
  savingsRate?: number
  transactions: number
  perDay: number
  months: { month: string; income: number; expense: number }[]
  bestMonth?: string
  costliestMonth?: string
  categories: CategoryTotal[]
  merchants: { name: string; total: number; count: number }[]
  mostVisited?: string
  mostVisitedCount: number
  biggest?: { payee?: string; category?: string; amount: number; day: string }
  busiestWeekday?: string
  noSpendDays: number
  lastYearExpense: number
  lastYearIncome: number
  networthStart?: number
  networthEnd?: number
  partial: boolean
}

/** An older-mail import running on the server (see GET /mail/import). */
export interface MailImport {
  state: 'IDLE' | 'CONNECTING' | 'RUNNING' | 'DONE' | 'CANCELLED' | 'FAILED'
  since?: string
  total?: number
  done: number
  added: number
  startedAt?: string
  finishedAt?: string
  error?: string
}

export interface BackupStatus {
  enabled: boolean
  dir: string
  keep: number
  lastOk?: string
  lastError?: string
  lastErrorAt?: string
  stale: boolean
  backups: { file: string; sizeBytes: number; createdAt: string }[]
}

export type ResetPart = 'DATA' | 'LEARNED' | 'CATEGORIES' | 'SETTINGS' | 'CONNECTIONS'

/** What each part of a reset would remove (Settings → Import & backups → Reset). */
export interface ResetPreview {
  accounts: number
  transactions: number
  people: number
  statements: number
  holdings: number
  messages: number
  learned: number
  categories: number
  settings: number
  tokens: number
  pocketIdLinked: boolean
  backupsOn: boolean
}

export interface MfScheme {
  code: string
  name: string
  nav?: number
  navDate?: string
}

export interface SmsResult {
  status: EmailStatus
  message: string
  messageId: number
  transaction?: { id: number; direction: Direction; amount: number; currency: string; account: string; counterparty?: string; category?: string; occurredAt: string }
  parsed?: { bank: string; accountType: string; direction: Direction; amount: number; currency: string; last4?: string; date?: string; time?: string; counterparty?: string; reference?: string; balance?: number }
}

/** What an API token may do: exactly one job each. */
export type TokenJob = 'SEND_SMS' | 'READ_TRANSACTIONS' | 'ADD_TRANSACTIONS' | 'READ_BALANCES' | 'READ_TOTALS'

export interface ApiToken {
  id: number
  name: string
  job: TokenJob
  /** last characters of the token */
  hint: string
  /** category ids (and "none" for uncategorised) it's limited to; null = all */
  categories: string[] | null
  /** account ids it's limited to; null = all */
  accounts: number[] | null
  moneyIn: boolean
  includeNotes: boolean
  createdAt: string
  lastUsedAt?: string
}

export interface SmsPreview {
  direction?: Direction
  amount?: number
  accountId?: number
  counterparty?: string
  /** the message with whitespace collapsed; the spans below are [start, end] in it */
  flat: string
  amountAt?: number[]
  payeeAt?: number[]
  /** the category I already chose for its transaction */
  categoryId?: number
}

export interface TeachResult {
  message: Email
  txnId?: number
  learnedFormat: boolean
  learnedAccount: boolean
  alsoFixed: number
  /** no format was learned because it would change how this many earlier lessons are read */
  conflicts: number
  /** the format that had read it was paused: it has now been corrected too often */
  pausedFormat: boolean
  /** the format was folded into one it already knew for this kind of message */
  mergedFormat: boolean
  /** the category I picked while teaching */
  category?: string
  /** that category was remembered for messages worded like this, as it has no payee */
  categoryByWording: boolean
}

export interface Learned {
  formats: { id: number; skeleton: string; sample?: string; institution?: string; direction?: Direction; hits: number; lastUsedAt?: string; channel: 'SMS' | 'EMAIL'; kind: 'TXN' | 'SKIP'; corrections: number; paused: boolean; auto: boolean }[]
  payees: { id: number; rawKey: string; displayName: string; hits: number }[]
  senders: number
  /** email domains I trusted myself */
  trustedDomains: { domain: string; since?: string }[]
  /** each bank's own email domains, built in: always trusted, can't be removed */
  bankDomains: { institution: string; name: string; domains: string[] }[]
}

export type LineKind = 'MATCH' | 'POSSIBLE' | 'NEW'
export type LineDecision = 'MERGE' | 'ADD' | 'SKIP'

export interface ImportLine {
  id: number
  date: string
  time?: string
  description?: string
  counterparty?: string
  reference?: string
  direction: Direction
  amount: number
  balance?: number
  uncertain?: string
  kind?: LineKind
  match?: { id: number; direction: Direction; amount: number; occurredAt: string; timeEstimated: boolean; counterparty?: string; referenceNo?: string; source: string }
  matchReason?: string
  fills: { field: string; label: string; from?: string; to: string }[]
  decision?: LineDecision
  beforeStart: boolean
  balanceEffect?: number
}

export interface StatementImport {
  id: number
  status: 'REVIEW' | 'IMPORTED' | 'CANCELLED'
  label: string
  fileName?: string
  institution: Institution
  accountType: AccountType
  last4?: string
  from?: string
  to?: string
  opening?: number
  closing?: number
  creditLimit?: number
  account?: AccountRef
  accountStart?: string
  checks: { label: string; ok: boolean; detail: string }[]
  balance?: { at: string; statement: number; appNow: number }
  lines: ImportLine[]
  notInStatement: NonNullable<ImportLine['match']>[]
}

export interface ImportResult {
  added: number
  updated: number
  skipped: number
  startingBalance?: number
}

// ---- Subscription watch -------------------------------------------------------------------------------------
export interface PriceChange {
  from: number
  to: number
  on: string
}
export interface Subscription {
  key: string
  name: string
  accountId?: number
  account?: string
  category?: string
  categoryColor?: string
  amount: number
  every: string
  monthly: number
  yearly: number
  since: string
  lastPaid: string
  nextDue: string
  timesPaid: number
  status: 'ACTIVE' | 'NEW' | 'STOPPED'
  priceChange?: PriceChange
  paidThisYear: number
}
/** See SubscriptionService.Alert for which fields each kind uses. */
export interface SubscriptionAlert {
  key: string
  kind: 'PRICE_UP' | 'PRICE_DOWN' | 'DOUBLE' | 'NEW' | 'STOPPED'
  subscriptionKey: string
  name: string
  amount: number
  previous?: number
  perYear?: number
  every: string
  day: string
  otherDay?: string
  account?: string
  otherAccount?: string
  txnIds: number[]
}
export interface Subscriptions {
  items: Subscription[]
  alerts: SubscriptionAlert[]
  monthly: number
  yearly: number
  hidden: { key: string; name: string }[]
}

// ---- Unusual activity ---------------------------------------------------------------------------------------
export type UnusualKind = 'ALLOCATION' | 'TRANSFER' | 'STATEMENT' | 'ADJUSTMENT' | 'DOUBLE_CHARGE' | 'BIG_FOR_MERCHANT' | 'NEW_PAYEE_BIG' | 'FOREIGN' | 'LATE_NIGHT'
export interface UnusualReason {
  kind: UnusualKind
  otherTxnId?: number
  minutesApart?: number
  typical?: number
  timesBefore?: number
  currency?: string
  originalAmount?: number
}
export interface UnusualItem {
  key: string
  txnId: number
  name?: string
  accountId?: number
  account?: string
  amount: number
  at: string
  reasons: UnusualReason[]
}
export interface RefundWatch {
  txnId: number
  name?: string
  account?: string
  amount: number
  paidAt: string
  expectedBy: string
  status: 'WAITING' | 'LATE' | 'ARRIVED'
  refundTxnId?: number
  refunded?: number
  refundedAt?: string
}
export interface Unusual {
  items: UnusualItem[]
  refunds: RefundWatch[]
}

/** A bank payment that looks like a card's bill, though the card never reported it (asked about in To check). */
export interface CardPaymentSuggestion {
  txnId: number
  amount: number
  occurredAt: string
  from: string
  payee?: string
  cardId: number
  card: string
}
