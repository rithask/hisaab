import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { SIGNED_OUT_KEY } from './pages/Login'
import { api, type Account, type Category, type Feature, type Person, type Settings } from './api'

export const useAccounts = () => useQuery({ queryKey: ['accounts'], queryFn: () => api<Account[]>('/accounts') })
export const useCategories = () => useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/categories'), staleTime: 5 * 60_000 })
export const usePeople = () => useQuery({ queryKey: ['people'], queryFn: () => api<Person[]>('/people') })

/** Mutation that refreshes everything money-related afterwards (balances, dashboard, lists all depend on each other). */
export function useMoneyMutation<TVars, TData = unknown>(fn: (v: TVars) => Promise<TData>, onSuccess?: (d: TData, v: TVars) => void) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (d, v) => {
      qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
      onSuccess?.(d, v)
    },
  })
}

export const useSettings = () => useQuery({ queryKey: ['settings'], queryFn: () => api<Settings>('/settings') })

/** Whether an optional feature is switched on (Settings → Features); undefined while settings load. */
export function useFeature(f: Feature): boolean | undefined {
  const s = useSettings()
  return s.data ? (s.data.features?.[f] ?? true) : undefined
}

/** Sign out on this device: end the session, drop saved data and show the sign-in screen. */
export function useSignOut() {
  return () => {
    try {
      localStorage.setItem('hisaab:logout-pending', '1')
    } catch {
      // The current tab still locks if storage is unavailable.
    }
    try {
      sessionStorage.setItem(SIGNED_OUT_KEY, '1') // don't bounce straight back to the identity provider
    } catch {
      // storage unavailable
    }
    window.dispatchEvent(new Event('hisaab:logout'))
  }
}

/** Preserve expanded lists when following a row into Activity and returning with Back. */
export function useExpansion(key: string, defaultOpen = false) {
  const [params, setParams] = useSearchParams()
  const open = params.has(key) ? params.get(key) === '1' : defaultOpen
  const change = (expanded: boolean) => {
    if (expanded === open) return
    const next = new URLSearchParams(params)
    if (expanded === defaultOpen) next.delete(key)
    else next.set(key, expanded ? '1' : '0')
    setParams(next, { replace: true })
  }
  return [open, change] as const
}
