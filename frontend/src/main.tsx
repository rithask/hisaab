import { IconContext } from '@phosphor-icons/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ApiError } from './api'
import './index.css'
import { setTimeZone } from './format'
import { setupPwa } from './pwa'

setupPwa()

// Mark keyboard navigation so focus rings appear for it, and clear the mark on any tap or click.
const root = document.documentElement
window.addEventListener('keydown', (e) => e.key === 'Tab' && root.setAttribute('data-keyboard', ''), true)
window.addEventListener('pointerdown', () => root.removeAttribute('data-keyboard'), true)

const queryClient = new QueryClient({
  defaultOptions: {
    // Let the service worker handle offline reads. Writes fail immediately in api(), never queue.
    mutations: { networkMode: 'always', retry: false },
    queries: {
      networkMode: 'offlineFirst',
      staleTime: 30_000,
      retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
    },
  },
})

// Start the zone lookup alongside authentication. Never change the zone mid-session
// if a late response arrives after the offline fallback.
async function resolveZone() {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 1500)
  try {
    const response = await fetch('/api/health', { signal: controller.signal })
    if (!response.ok) return
    const { timeZone } = await response.json()
    setTimeZone(timeZone)
    if (timeZone) localStorage.setItem('hisaab:zone', timeZone)
  } catch {
    // Offline or persistent storage unavailable. Keep the last known zone.
  } finally {
    clearTimeout(timeout)
  }
}

try {
  setTimeZone(localStorage.getItem('hisaab:zone') ?? undefined)
} catch {
  // Private browsing can block storage.
}
const zoneReady = resolveZone()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      {/* reducedMotion="user": anyone with Reduce Motion on gets fades only, no movement */}
      <MotionConfig reducedMotion="user">
        <IconContext.Provider value={{ weight: 'regular', size: 20 }}>
          <App zoneReady={zoneReady} />
        </IconContext.Provider>
      </MotionConfig>
    </QueryClientProvider>
  </StrictMode>,
)
