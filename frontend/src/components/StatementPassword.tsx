import { Field, Input, Toggle } from './ui'

export interface PdfCredentials {
  password: string
  remember: boolean
}

export function StatementPassword({ value, onChange, required }: {
  value: PdfCredentials
  onChange: (next: PdfCredentials) => void
  required: boolean
}) {
  return (
    <div className="space-y-3">
      <Field label={required ? 'PDF password' : 'PDF password (optional)'}>
        <Input
          type="password"
          autoComplete="off"
          value={value.password}
          required={required}
          onChange={(event) => onChange({ password: event.target.value, remember: !!event.target.value && value.remember })}
        />
      </Field>
      {value.password && (
        <Toggle checked={value.remember} onChange={(remember) => onChange({ ...value, remember })} label="Remember password" />
      )}
    </div>
  )
}
