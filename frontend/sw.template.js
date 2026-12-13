/* Hisaab service worker. Generated at build time by vite.config.ts from sw.template.js, which fills in
 * the version and the list of app files below.
 *
 *   app files   kept on the device (names change every build), so the app opens instantly and offline
 *   pages       network first; offline, the saved app opens instead
 *   /api data   network first; offline, the last saved copy is shown. Cleared on sign-out and when the
 *               session ends (a 401), so data doesn't outlive the sign-in.
 *   never kept  sign-in (/oauth2, /login), downloads and anything that isn't a JSON GET
 */
const VERSION = '__VERSION__'
const SHELL = __SHELL__
const SHELL_CACHE = 'hisaab-shell-' + VERSION
const DATA_CACHE = 'hisaab-data'
// JSON that's never kept: sign-in state other than "who am I", and backups.
const SKIP = ['/api/auth/login', '/api/auth/logout', '/api/auth/link', '/api/auth/oidc', '/api/auth/options', '/api/backups']

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('hisaab-shell-') && k !== SHELL_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

let generation = 0
let writes = Promise.resolve()
async function clearData() {
  generation++
  writes = writes.then(() => caches.delete(DATA_CACHE)).catch(() => false)
  await writes
}

self.addEventListener('message', (e) => {
  if (e.data === 'clear-data') e.waitUntil(clearData())
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  const p = url.pathname
  if (p.startsWith('/oauth2/') || p.startsWith('/login/')) return
  if (p.startsWith('/api/')) {
    if (SKIP.some((s) => p.startsWith(s))) return
    const result = data(req)
    e.respondWith(result.then(({ response }) => response))
    e.waitUntil(result.then(({ saved }) => saved).catch(() => undefined))
    return
  }
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('/', { cacheName: SHELL_CACHE })))
    return
  }
  e.respondWith(caches.match(req, { cacheName: SHELL_CACHE }).then((hit) => hit || fetch(req)))
})

async function data(req) {
  const version = generation
  let response
  try {
    response = await fetch(req)
  } catch (error) {
    if (req.signal.aborted) throw error
    await writes
    const hit = await caches.match(req, { cacheName: DATA_CACHE }).catch(() => undefined)
    if (hit && version === generation) return { response: hit }
    throw error
  }

  if (response.status === 401) await clearData()
  if (!response.ok || version !== generation || !response.headers.get('content-type')?.includes('application/json')) {
    return { response }
  }

  // Clone before the page consumes the body. Serialise writes and logout without delaying online reads.
  const copy = response.clone()
  writes = writes.then(async () => {
    if (generation !== version) return
    const cache = await caches.open(DATA_CACHE)
    await cache.put(req, copy)
    const entries = (await cache.keys()).filter(key => new URL(key.url).pathname !== '/api/auth/me')
    for (const old of entries.slice(0, -120)) await cache.delete(old)
  }).catch(() => undefined)
  return { response, saved: writes }
}
