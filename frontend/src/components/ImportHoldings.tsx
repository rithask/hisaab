import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { api, type HoldingImport, type HoldingPreview } from '../api'
import { useMoneyMutation } from '../hooks'
import { Button, Confirm, ErrorText, Toggle } from './ui'

export default function ImportHoldings({ onDone }: { onDone: (message: string) => void }) {
  const [replace, setReplace] = useState(false)
  const preview = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData()
      form.append('file', file)
      const plan = await api<HoldingPreview>('/holdings/import/preview', { form })
      return { plan, file }
    },
  })
  const save = useMoneyMutation('prices',
    ({ plan, file }: { plan: HoldingPreview; file: File }) => {
      const form = new FormData()
      form.append('file', file)
      form.append('revision', plan.revision)
      form.append('replace', String(replace))
      return api<HoldingImport>('/holdings/import', { form })
    },
    (result) => onDone(`Imported ${result.imported} · Removed ${result.removed} · Skipped ${result.skipped.length}`),
  )
  const plan = preview.data?.plan
  const submit = () => {
    if (preview.data && !save.isPending) save.mutate(preview.data)
  }

  return (
    <div className="space-y-4">
      <p className="ink-2 text-label">Download the holdings CSV from Kite → Holdings.</p>
      <input
        aria-label="Holdings CSV"
        className="w-full py-2"
        type="file"
        accept=".csv,text/csv"
        disabled={preview.isPending || save.isPending}
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (!file) return
          save.reset()
          setReplace(false)
          preview.mutate(file)
        }}
      />
      {preview.isPending && <p>Reading file…</p>}
      <ErrorText error={preview.error ?? save.error} />
      {plan && (
        <>
          <p>Add · {plan.added.join(', ') || 'None'}</p>
          <p>Update · {plan.updated.join(', ') || 'None'}</p>
          {plan.skipped.length > 0 && <p className="text-attention">Skipped · {plan.skipped.join(', ')}</p>}
          {plan.removed.length > 0 && (
            <>
              <p>
                {replace ? 'Remove' : 'Keep'} · {plan.removed.join(', ')}
              </p>
              {plan.skipped.length ? (
                <p>Fix skipped rows to enable removal.</p>
              ) : (
                <Toggle checked={replace} onChange={setReplace} label="Remove stocks missing from file" />
              )}
            </>
          )}
          {replace ? (
            <Confirm ask={`Import and remove ${plan.removed.join(', ')}?`} yes="Import and remove" onYes={submit} busy={save.isPending}>
              {(ask) => (
                <Button className="w-full" onClick={ask} disabled={save.isPending}>
                  Review removal
                </Button>
              )}
            </Confirm>
          ) : (
            <Button className="w-full" onClick={submit} disabled={save.isPending}>
              Import stocks
            </Button>
          )}
        </>
      )}
    </div>
  )
}
