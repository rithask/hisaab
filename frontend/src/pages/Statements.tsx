import { useQuery } from '@tanstack/react-query'
import { FileText, UploadSimple } from '@phosphor-icons/react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError, type Statement, type StatementImport } from '../api'
import {
  Badge,
  Button,
  Empty,
  ErrorText,
  List,
  PageHeader,
  QueryError,
  Section,
  PageSkeleton,
  PillSelect,
  Sheet,
  Page,
  IconBadge,
  MORE,
} from '../components/ui'
import { StatementPassword } from '../components/StatementPassword'
import { dateTime, monthKey, monthLabel } from '../format'
import { useAccounts, useMoneyMutation } from '../hooks'

export default function Statements() {
  const list = useQuery({ queryKey: ['statements'], queryFn: () => api<Statement[]>('/statements') })
  const accounts = useAccounts()
  const assign = useMoneyMutation(({ id, accountId }: { id: number; accountId: number | null }) =>
    api(`/statements/${id}`, { method: 'PATCH', body: { accountId } }),
  )
  const nav = useNavigate()
  // Saved PDFs: try remembered passwords first, and only ask when none of them opens the file.
  const [credentials, setCredentials] = useState({ password: '', remember: false })
  const importSaved = useMoneyMutation(
    (id: number) => api<StatementImport>(`/statements/${id}/import`, { body: credentials }),
    (review) => nav(`/import/${review.id}`),
  )
  const [lockedStatement, setLockedStatement] = useState<number | null>(null)
  const readStatement = async (id: number) => {
    try {
      await importSaved.mutateAsync(id)
    } catch (error) {
      // Other failures stay visible through ErrorText on the current screen.
      if (error instanceof ApiError && error.code === 'PASSWORD') setLockedStatement(id)
    }
  }
  const closePassword = () => {
    if (importSaved.isPending) return
    setLockedStatement(null)
    setCredentials({ password: '', remember: false })
    importSaved.reset()
  }
  if (list.error) return <QueryError error={list.error} retry={() => list.refetch()} />
  if (!list.data) return <PageSkeleton />
  const groups = new Map<number, Statement[]>()
  for (const statement of list.data) {
    const account = statement.account?.id ?? 0
    const group = groups.get(account) ?? []
    group.push(statement)
    groups.set(account, group)
  }
  return (
    <Page>
      <PageHeader
        back={MORE}
        title="Statements"
        action={
          <Button size="sm" onClick={() => nav('/import')}>
            <UploadSimple size={16} /> Import
          </Button>
        }
      />
      <ErrorText error={assign.error ?? (lockedStatement === null ? importSaved.error : null)} />
      <Sheet half title="Unlock statement" open={lockedStatement !== null} onClose={closePassword}>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (lockedStatement !== null && !importSaved.isPending) void readStatement(lockedStatement)
          }}
        >
          <StatementPassword value={credentials} onChange={setCredentials} required />
          <ErrorText error={importSaved.error} />
          <Button className="w-full" type="submit" disabled={!credentials.password || importSaved.isPending}>
            {importSaved.isPending ? 'Reading…' : 'Review statement'}
          </Button>
        </form>
      </Sheet>
      {list.data.length === 0 ? (
        <Empty icon={FileText} title="No statements yet">
          Import a PDF or forward a statement by email.
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-x-4 lg:grid-cols-2">
          {Array.from(groups, ([id, statements]) => (
            <Section key={id} title={statements[0].account?.name ?? 'Unassigned'}>
              <List>
                {statements.map((s) => (
                  // Actions go on their own line under the text, so the name and note get the full width.
                  <div key={s.id} className="flex items-start gap-3 px-4 py-3">
                    <IconBadge icon={FileText} />
                    <div className="min-w-0 flex-1">
                      <a href={`/api/statements/${s.id}/file`} target="_blank" rel="noreferrer" className="block">
                        <p className="truncate text-body font-semibold">{s.periodLabel || 'Received ' + monthLabel(monthKey(new Date(s.receivedAt)))}</p>
                        <p className="ink-2 text-small">
                          {s.fileName} · {s.fromEmail ? 'from email' : 'uploaded'} · {dateTime(s.receivedAt)}
                        </p>
                        {s.importNote && s.importStatus !== 'REVIEW' && <p className="ink-3 mt-0.5 text-small">{s.importNote}</p>}
                      </a>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <StatusAction s={s} busy={importSaved.isPending} onImport={() => void readStatement(s.id)} />
                        <PillSelect
                          className="max-w-48"
                          value={s.account?.id ?? ''}
                          onChange={(e) => assign.mutate({ id: s.id, accountId: e.target.value ? Number(e.target.value) : null })}
                          aria-label="Account"
                        >
                          <option value="">Unassigned</option>
                          {(accounts.data ?? []).map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </PillSelect>
                      </div>
                    </div>
                  </div>
                ))}
              </List>
            </Section>
          ))}
        </div>
      )}
      <p className="ink-3 mt-4 px-1 text-caption">PDFs are stored as received.</p>
    </Page>
  )
}

/** What can be done with a saved statement right now, as one small button or label. */
function StatusAction({ s, busy, onImport }: { s: Statement; busy: boolean; onImport: () => void }) {
  if (s.importStatus === 'IMPORTED') return <Badge tone="positive">Imported</Badge>
  if (s.importStatus === 'UNSUPPORTED') return <Badge>Not supported</Badge>
  const label = s.importStatus === 'REVIEW' ? 'Review' : s.importStatus === 'NEEDS_PASSWORD' ? 'Unlock' : s.importStatus === 'ERROR' ? 'Retry' : 'Import'
  return (
    <Button size="sm" variant={s.importStatus === 'REVIEW' || s.importStatus === 'NEEDS_PASSWORD' ? 'primary' : 'secondary'} disabled={busy} onClick={onImport}>
      {label}
    </Button>
  )
}
