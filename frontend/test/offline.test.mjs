import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

function worker(fetch, put = async () => {}) {
  const events = {}
  const entries = new Map()
  const cache = {
    async put(req, copy) { await put(); entries.set(req.url, copy) },
    async keys() { return [...entries.keys()].map(url => ({ url })) },
    async delete(req) { entries.delete(req.url) },
  }
  const caches = {
    async open() { return cache },
    async delete() { entries.clear() },
    async match(req) { return entries.get(req.url) },
  }
  const self = { location: { origin: 'https://example.test' }, addEventListener(type, fn) { events[type] = fn } }
  const source = readFileSync(new URL('../sw.template.js', import.meta.url), 'utf8')
  runInNewContext(source, { self, caches, fetch, URL, __SHELL__: [] })
  const read = (path = '/api/home') => {
    const result = {}
    events.fetch({ request: new Request(self.location.origin + path),
      respondWith(p) { result.response = p }, waitUntil(p) { result.saved = p } })
    return result
  }
  return { entries, read, clear: () => new Promise(resolve => events.message({ data: 'clear-data', waitUntil: resolve })) }
}

test('online reads finish while storage is busy, logout wins over delayed writes', async () => {
  const gate = Promise.withResolvers()
  const w = worker(async () => Response.json({ ok: true }), () => gate.promise)
  const first = w.read()
  assert.equal((await first.response).status, 200)
  const clear = w.clear()
  gate.resolve()
  await Promise.all([first.saved, clear])
  assert.equal(w.entries.size, 0)
})

test('offline fallback honours the limit and clears on session expiry', async () => {
  let status = 200
  const w = worker(async () => {
    if (!status) throw Error('offline')
    return Response.json({ status }, { status })
  })
  assert.equal(w.read('/api/backups').response, undefined)
  await w.read('/api/auth/me').saved
  for (let i = 0; i < 122; i++) await w.read('/api/items/' + i).saved
  assert.equal(w.entries.size, 121)
  status = 0
  assert.ok(await w.read('/api/auth/me').response)
  await assert.rejects(w.read('/api/items/0').response)
  status = 401
  await w.read().response
  assert.equal(w.entries.size, 0)
})
