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
  TextButton,
  Field,
  Select,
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
  const [editing, setEditing] = useState<Statement | null>(null)
  const [accountId, setAccountId] = useState<number | null>(null)
  const assign = useMoneyMutation('ledger',
    ({ id, accountId }: { id: number; accountId: number | null }) => api(`/statements/${id}`, { method: 'PATCH', body: { accountId } }),
    () => setEditing(null),
  )
  const nav = useNavigate()
  // Saved PDFs: try remembered passwords first, and only ask when none of them opens the file.
  const [credentials, setCredentials] = useState({ password: '', remember: false })
  const importSaved = useMoneyMutation('ledger',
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
      <ErrorText error={lockedStatement === null ? importSaved.error : null} />
      <Sheet
        half
        title="Statement account"
        open={!!editing}
        onClose={() => {
          if (!assign.isPending) setEditing(null)
        }}
      >
        {editing && (
          <div className="space-y-4">
            <p className="ink-2 break-all text-label">{editing.fileName}</p>
            <Field label="Account">
              <Select aria-label="Account" value={accountId ?? ''} onChange={(event) => setAccountId(event.target.value ? Number(event.target.value) : null)}>
                <option value="">Unassigned</option>
                {editing.account && !accounts.data?.some((a) => a.id === editing.account?.id) && (
                  <option value={editing.account.id}>{editing.account.name}</option>
                )}
                {accounts.data?.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </Select>
            </Field>
            <QueryError error={accounts.error} retry={() => accounts.refetch()} />
            <ErrorText error={assign.error} />
            <Button
              className="w-full"
              disabled={assign.isPending || accountId === (editing.account?.id ?? null)}
              onClick={() => assign.mutate({ id: editing.id, accountId })}
            >
              Save
            </Button>
          </div>
        )}
      </Sheet>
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
        <div className="grid grid-cols-1 gap-x-4 lg:has-[>section+section]:grid-cols-2">
          {Array.from(groups, ([id, statements]) => (
            <Section key={id} title={statements[0].account?.name ?? 'Unassigned'}>
              <List>
                {statements.map((s) => (
                  // Actions go on their own line under the text, so the name and note get the full width.
                  <div key={s.id} className="flex items-start gap-3 px-4 py-3">
                    <IconBadge icon={FileText} />
                    <div className="min-w-0 flex-1">
                      <a href={`/api/statements/${s.id}/file`} target="_blank" rel="noreferrer" className="block wrap-anywhere">
                        <p className="truncate text-body font-semibold">{s.periodLabel || 'Received ' + monthLabel(monthKey(new Date(s.receivedAt)))}</p>
                        <p className="ink-2 text-small">
                          {s.fileName} · {s.fromEmail ? 'from email' : 'uploaded'} · {dateTime(s.receivedAt)}
                        </p>
                        {s.importNote && s.importStatus !== 'REVIEW' && <p className="ink-3 mt-0.5 text-small">{s.importNote}</p>}
                      </a>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <StatusAction s={s} busy={importSaved.isPending} onImport={() => void readStatement(s.id)} />
                        <TextButton
                          className="min-h-11 text-small"
                          onClick={() => {
                            assign.reset()
                            setAccountId(s.account?.id ?? null)
                            setEditing(s)
                          }}
                        >
                          {s.account ? 'Change account' : 'Assign account'}
                        </TextButton>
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
