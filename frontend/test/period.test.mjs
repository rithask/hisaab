import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'

// Use the app's JSX transform without listening on a port or starting the backend.
const vite = await createServer({
  cacheDir: 'node_modules/.vite-test',
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const { periodBounds, activityLink } = await vite.ssrLoadModule('/src/period.ts')

test('compare elapsed weeks and months, including leap years', () => {
  assert.equal(periodBounds('week', '2026-12-07', '2026-12-09').previousEnd, '2026-12-03')
  assert.equal(periodBounds('month', '2026-12-01', '2026-12-13').previousEnd, '2026-11-14')
  assert.equal(periodBounds('month', '2024-03-01', '2024-03-29').previousEnd, '2024-03-01')
  assert.equal(periodBounds('month', '2025-03-01', '2025-03-29').comparable, false)
  assert.equal(periodBounds('month', '2025-03-01', '2025-04-12').previousEnd, '2025-03-01')
})

test('drill-down includes exactly the selected days, direction and merchant', () => {
  const url = activityLink('2024-02-29', '2024-03-01', 'DEBIT', null, 'A & B')
  const params = new URL(url, 'https://example.test').searchParams
  assert.equal(params.get('to'), '2024-02-29')
  assert.equal(params.get('merchant'), 'A & B')
  assert.equal(params.get('uncategorized'), 'true')
  assert.equal(params.get('direction'), 'DEBIT')
})
