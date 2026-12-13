import { usePrefetchQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { lazy, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { api } from './api'
import { homeQuery } from './hooks'
import Layout from './components/Layout'
import { clearSavedData, useOnline } from './pwa'
import { Button, PageSkeleton } from './components/ui'
import Login from './pages/Login'

// Every page but sign-in is its own file, loaded the first time it's opened (Layout shows a skeleton
// meanwhile). The service worker keeps them all for offline use.
const Home = lazy(() => import('./pages/Home'))
const Accounts = lazy(() => import('./pages/Accounts'))
const Categories = lazy(() => import('./pages/Categories'))
const Budgets = lazy(() => import('./pages/Budgets'))
const NetWorth = lazy(() => import('./pages/NetWorth'))
const Review = lazy(() => import('./pages/Review'))
const Repeating = lazy(() => import('./pages/Repeating'))
const ToRepeating = lazy(() => import('./pages/Repeating').then((m) => ({ default: m.ToRepeating })))
const Unusual = lazy(() => import('./pages/Unusual'))
const ImportStatement = lazy(() => import('./pages/ImportStatement'))
const Inbox = lazy(() => import('./pages/Inbox'))
const Invest = lazy(() => import('./pages/Invest'))
const More = lazy(() => import('./pages/More'))
const People = lazy(() => import('./pages/People'))
const PersonDetail = lazy(() => import('./pages/PersonDetail'))
const Reports = lazy(() => import('./pages/Reports'))
const Settings = lazy(() => import('./pages/Settings'))
const Setup = lazy(() => import('./pages/Setup'))
const Statements = lazy(() => import('./pages/Statements'))
const Transactions = lazy(() => import('./pages/Transactions'))

// Start data and code together after authentication and time zone resolution.
function HomeRoute() {
  usePrefetchQuery(homeQuery())
  return <Home />
}

export default function App({ zoneReady }: { zoneReady: Promise<void> }) {
  const [hasZone, setHasZone] = useState(false)
  useEffect(() => { void zoneReady.then(() => setHasZone(true)) }, [zoneReady])
  const qc = useQueryClient()
  const online = useOnline()
  const [pending, setPending] = useState(() => {
    try {
      return !!localStorage.getItem('hisaab:logout-pending')
    } catch {
      return false
    }
  })
  const me = useQuery({
    queryKey: ['me'], queryFn: () => api<{ username: string }>('/auth/me'),
    retry: false, staleTime: Infinity, enabled: !pending,
  })
  const logout = useQuery({
    queryKey: ['logout'], enabled: pending && online, retry: false, gcTime: 0,
    queryFn: async () => {
      await clearSavedData()
      await api('/auth/logout', { method: 'POST' })
      try {
        localStorage.removeItem('hisaab:logout-pending')
      } catch {
        // No persistent storage.
      }
      return true
    },
  })
  useEffect(() => {
    if (pending && logout.isSuccess && !logout.isFetching) {
      qc.setQueryData(['me'], null)
      setPending(false)
      qc.removeQueries({ queryKey: ['logout'] })
    }
  }, [pending, logout.isSuccess, logout.isFetching, qc])

  useEffect(() => {
    const lock = () => {
      void qc.cancelQueries({ queryKey: ['me'] })
      qc.setQueryData(['me'], null)
      qc.removeQueries({ predicate: (q) => !['me', 'logout'].includes(String(q.queryKey[0])) })
      qc.getMutationCache().clear()
      void clearSavedData()
    }
    const signOut = () => { setPending(true); lock() }
    const storage = (e: StorageEvent) => {
      if (e.key === 'hisaab:logout-pending' && e.newValue) signOut()
    }
    window.addEventListener('storage', storage)
    window.addEventListener('hisaab:logout', signOut)
    window.addEventListener('hisaab:unauthorized', lock)
    return () => {
      window.removeEventListener('storage', storage)
      window.removeEventListener('hisaab:logout', signOut)
      window.removeEventListener('hisaab:unauthorized', lock)
    }
  }, [qc])

  if (pending) return (
    <div className="mx-auto max-w-md space-y-4 p-6">
      <p>{!online || logout.isError ? 'Locked on this device. Reconnect to finish signing out on the server.' : 'Signing out…'}</p>
      {(!online || logout.isError) && <Button disabled={!online} onClick={() => logout.refetch()}>Retry sign-out</Button>}
    </div>
  )
  if (me.isLoading || !hasZone) return <div className="px-4"><PageSkeleton /></div>
  if (!me.data) return <Login />

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomeRoute />} />
          <Route path="transactions" element={<Transactions />} />
          <Route path="people" element={<People />} />
          <Route path="people/:id" element={<PersonDetail />} />
          <Route path="invest" element={<Invest />} />
          <Route path="more" element={<More />} />
          <Route path="accounts" element={<Accounts />} />
          <Route path="categories" element={<Categories />} />
          <Route path="inbox" element={<Inbox />} />
          <Route path="statements" element={<Statements />} />
          <Route path="repeating" element={<Repeating />} />
          <Route path="bills" element={<ToRepeating />} />
          <Route path="budgets" element={<Budgets />} />
          <Route path="networth" element={<NetWorth />} />
          <Route path="review" element={<Review />} />
          <Route path="subscriptions" element={<ToRepeating />} />
          <Route path="unusual" element={<Unusual />} />
          <Route path="import" element={<ImportStatement />} />
          <Route path="import/:id" element={<ImportStatement />} />
          <Route path="reports" element={<Reports />} />
          <Route path="settings" element={<Settings />} />
          <Route path="settings/:section" element={<Settings />} />
          <Route path="setup" element={<Setup />} />
          {/* an old or mistyped address (a removed page, a stale bookmark) goes Home, not to a blank page */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
