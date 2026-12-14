import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createTestServer } from './test-server.mjs'

const server = await createTestServer()
after(() => server.close())
const { splitParticipants, showInBalances } = await server.ssrLoadModule('/src/people.ts')

test('archived people remain in their own saved splits and any reopened balance stays visible', () => {
  const active = { id: 1, archived: false, outstanding: 0 }
  const settled = { id: 2, archived: true, outstanding: 0 }
  const reopened = { id: 3, archived: true, outstanding: -5 }
  const people = [active, settled, reopened]
  assert.deepEqual(splitParticipants(people), [active])
  assert.deepEqual(splitParticipants(people, [2]), [active, settled])
  assert.deepEqual(people.filter(showInBalances), [active, reopened])
})
