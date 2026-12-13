import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

// Use the app's JSX transform without listening on a port or starting the backend.
const vite = await createServer({
  cacheDir: 'node_modules/.vite-test',
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const { AccountRow } = await vite.ssrLoadModule('/src/components/AccountRow.tsx')

function renderCard(values, archived = false) {
  const card = { outstanding: 1250, ...values }
  const account = { name: 'Example card', type: 'CREDIT_CARD', balance: card.outstanding, card, archived }
  return renderToStaticMarkup(createElement(AccountRow, { account }))
}

test('one tappable row keeps usage, available credit and estimated dues together', () => {
  const row = renderCard({
    creditLimit: 5000, utilizationPct: 25, available: 3750,
    statementSource: 'Estimated', remainingDue: 750.25, dueDate: '2026-12-15', daysToDue: 1,
  })
  assert.equal(row.match(/<button/g).length, 1)
  assert.match(row, /25% of limit used/)
  assert.match(row, /₹3,750 available/)
  assert.match(row, /Est. ₹750.25 due tomorrow/)
  assert.doesNotMatch(row, /Edit bill|Record payment|Adjust outstanding/)
})

test('missing data and a zero estimate never imply a paid bill', () => {
  const unknown = renderCard({})
  assert.match(unknown, /Bill amount unknown/)
  assert.doesNotMatch(unknown, /available|limit used/)
  assert.match(renderCard({ statementSource: 'Estimated', remainingDue: 0 }), /Estimated due ₹0/)
  assert.match(renderCard({ statementAmount: 1000, remainingDue: 0 }), /Bill paid/)
  assert.match(renderCard({ statementAmount: 0, remainingDue: 0 }), /No dues/)
})

test('overdue and inconsistent bills retain warnings', () => {
  const row = renderCard({ remainingDue: 1300, daysToDue: -2, dueDate: '2026-12-01' })
  assert.match(row, /₹1,300 overdue since/)
  assert.match(row, /Due exceeds outstanding/)
})

test('over-limit cards and credit balances keep their meaning', () => {
  const over = renderCard({ creditLimit: 1000, utilizationPct: 125, available: -250 })
  assert.match(over, /125% of limit used/)
  assert.match(over, /₹250 over limit/)
  const credit = renderCard({ outstanding: -50, creditLimit: 1000, utilizationPct: -5, available: 1050 })
  assert.match(credit, /₹50 credit/)
  assert.match(credit, /0% of limit used/)
  assert.match(credit, /₹1,050 available/)
})

test('archived cards omit active billing and usage prompts', () => {
  const row = renderCard({ remainingDue: 900, creditLimit: 5000, utilizationPct: 25, available: 3750 }, true)
  assert.doesNotMatch(row, /due|limit used|available/)
})

test('a partial payment leaves the unpaid amount visible', () => {
  const row = renderCard({ statementAmount: 1250, paidSinceStatement: 250, remainingDue: 1000, daysToDue: 0, dueDate: '2026-12-15' })
  assert.match(row, /₹1,000 remaining · due today/)
})
