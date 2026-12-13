import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createTestServer } from './test-server.mjs'

const server = await createTestServer()
after(() => server.close())
const { needsRefresh } = await server.ssrLoadModule('/src/invalidate.ts')

test('ledger changes refresh personal totals and card suggestions without fetching prices or backups', () => {
  for (const key of ['transactions', 'accounts', 'dashboard', 'home-review', 'reports', 'person', 'budgets', 'card-payments'])
    assert.ok(needsRefresh('ledger', key), key)
  for (const key of ['holdings', 'backups', 'settings', 'me']) assert.ok(!needsRefresh('ledger', key))
})

test('independent changes refresh dependent views and leave unrelated histories alone', () => {
  for (const key of ['holdings', 'networth', 'review', 'dashboard']) assert.ok(needsRefresh('prices', key))
  for (const scope of ['budgets', 'prices', 'tokens', 'backup', 'identity', 'preferences']) assert.ok(!needsRefresh(scope, 'transactions'))
  assert.ok(needsRefresh('bulk', 'holdings'))
  assert.ok(!needsRefresh('bulk', 'me'))
})
