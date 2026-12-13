import { useQuery } from '@tanstack/react-query'
import { api, type Txn } from '../api'
import { Sheet } from './ui'
import { lazy, Suspense } from 'react'

const TxnDetail = lazy(() => import('./TxnDetail').then(module => ({ default: module.TxnDetail })))
const AddTxnForm = lazy(() => import('./AddTxnForm'))

export function AddTxnSheet({ open, onClose, personId }: { open: boolean; onClose: () => void; personId?: number }) {
  return (
    <Sheet open={open} onClose={onClose} title="Add transaction">
      {open && <Suspense fallback={<p role="status">Loading…</p>}><AddTxnForm personId={personId} onClose={onClose} /></Suspense>}
    </Sheet>
  )
}

export default function TxnSheet({ txn, onClose }: { txn: Txn | null; onClose: () => void }) {
  return (
    <Sheet view open={!!txn} onClose={onClose} title="Transaction">
      {txn && <Suspense fallback={<p role="status">Loading…</p>}><TxnDetail key={txn.id} txn={txn} onClose={onClose} /></Suspense>}
    </Sheet>
  )
}

/** Opens the transaction sheet for an id (from an alert or a list that doesn't carry the whole transaction). */
export function TxnSheetById({ id, onClose }: { id: number | null; onClose: () => void }) {
  const q = useQuery({ queryKey: ['transaction', id], queryFn: () => api<Txn>(`/transactions/${id}`), enabled: id != null })
  return <TxnSheet txn={id != null ? (q.data ?? null) : null} onClose={onClose} />
}
