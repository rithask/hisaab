import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createTestServer } from './test-server.mjs'

const vite = await createTestServer()
after(() => vite.close())
const { periodBounds, activityLink, activityRanges } = await vite.ssrLoadModule('/src/period.ts')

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

test('Activity presets use inclusive month ends and the Indian financial year', () => {
  const ranges = activityRanges('2024-03-01')
  assert.equal(ranges[1].to, '2024-02-29')
  assert.equal(ranges[3].from, '2023-04-01')
  assert.equal(activityRanges('2024-04-01')[3].from, '2024-04-01')
  assert.equal(activityRanges('2026-01-10')[2].from, '2025-11-01')
})
