import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createTestServer } from './test-server.mjs'

const vite = await createTestServer()
after(() => vite.close())
const { default: TxnRow } = await vite.ssrLoadModule('/src/components/TxnRow.tsx')

function render(values) {
  const transaction = {
    amount: 100, direction: 'DEBIT', occurredAt: '2026-01-01T00:00:00Z',
    account: { name: 'Example' }, ...values,
  }
  return renderToStaticMarkup(createElement(TxnRow, { t: transaction, onClick() {} }))
}

test('split rows show both the full payment and my share', () => {
  const row = render({ sharedAmount: 40, myAmount: 60 })
  assert.match(row, /Your share ₹60.00/)
  assert.match(row, /₹100.00/)
})

test('only income left after a partial repayment counts', () => {
  const row = render({ direction: 'CREDIT', myAmount: 10 })
  assert.match(row, /Income ₹10.00/)
  assert.doesNotMatch(row, /Your share/)
})

test('transfers and balance adjustments are never marked as personal spending', () => {
  for (const source of ['MANUAL', 'ADJUSTMENT']) {
    const row = render({ source, transfer: true, myAmount: 20 })
    assert.doesNotMatch(row, /Your share|Spent/)
  }
})
