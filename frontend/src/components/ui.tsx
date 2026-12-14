import { Info, CaretDown, CaretLeft, CaretRight, Check, MagnifyingGlass, X, type Icon as PhIcon } from '@phosphor-icons/react'
import { AnimatePresence, motion, useIsPresent } from 'motion/react'
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ComponentProps,
  type InputHTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { money, money0 } from '../format'
import { useReducedMotion, QUICK, BASE, MOVE, BACKDROP_FADE, DIALOG_POP, SHEET_SLIDE } from '../motion'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/** A new page rises slightly as it fades in. */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  const reducedMotion = useReducedMotion()
  return (
    <motion.div initial={reducedMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={BASE} className={className}>
      {children}
    </motion.div>
  )
}

/** Plain block (kept so pages can group content; no animation of its own). */
export function Rise({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={className}>{children}</div>
}

// ---- Surfaces -----------------------------------------------------------------------------------

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag onClick={onClick} className={cx('surface block w-full rounded-card p-4 text-left', onClick && 'pressable', className)}>
      {children}
    </Tag>
  )
}

export function Section({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('mt-6', className)}>
      <div className="mb-2 flex min-h-6 items-center justify-between px-1">
        <h2 className="text-body font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

/** Grouped list inside a card: rows separated by hairlines. */
export function List({ children, className, animate = true }: { children: ReactNode; className?: string; animate?: boolean }) {
  return <div className={cx('surface overflow-hidden rounded-card [&>*+*]:border-t [&>*+*]:border-line', animate && 'motion-safe:list-enter', className)}>{children}</div>
}

type Parent = { to: string; label: string }
/** The parent of every page listed under the More tab. */
export const MORE: Parent = { to: '/more', label: 'More' }

/**
 * The back button names the page it goes to, as on iPhone.
 * @param back a link to the page above, on phones only (wide screens have the sidebar): {@link MORE} for a page
 *             listed under the More tab
 * @param up   the same on every screen, for a page opened from inside another one (Settings → Messages)
 */
export function PageHeader({ title, subtitle, action, back, up }: { title: string; subtitle?: ReactNode; action?: ReactNode; back?: Parent; up?: Parent }) {
  const nav = useNavigate()
  const parent = up ?? back
  return (
    <header className="mb-5 pt-1">
      {parent && <BackButton label={parent.label} onClick={() => nav(parent.to)} className={cx(!up && 'lg:hidden')} />}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-heading font-bold leading-tight tracking-[-0.02em]">{title}</h1>
          {subtitle && <p className="ink-2 mt-0.5 text-body">{subtitle}</p>}
        </div>
        {action}
      </div>
    </header>
  )
}

// ---- Controls -----------------------------------------------------------------------------------

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'glass'
export function Button({
  variant = 'primary',
  size = 'md',
  pending = false,
  className,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md'; pending?: boolean }) {
  const v: Record<Variant, string> = {
    primary: 'accent-fill',
    secondary: 'bg-control text-ink',
    ghost: 'text-ink-2 hover:bg-hover hover:text-ink',
    danger: 'bg-[color-mix(in_oklab,var(--negative)_12%,transparent)] text-negative',
    glass: 'glass text-ink',
  }
  return (
    <button
      {...p}
      disabled={pending || p.disabled}
      aria-busy={pending || undefined}
      className={cx(
        'pressable inline-flex items-center justify-center gap-1.5 rounded-full font-semibold disabled:pointer-events-none disabled:opacity-40',
        size === 'sm' ? 'tap min-h-9 px-4 py-1 text-label' : 'min-h-12 px-5 py-2 text-body',
        v[variant],
        className,
      )}
    >
      {pending ? 'Saving…' : p.children}
    </button>
  )
}

const iconSizes = { xs: ['h-7 w-7', 14], sm: ['h-9 w-9', 17], md: ['h-11 w-11', 20] } as const
const iconButtonStyles = { neutral: 'bg-control text-ink', raised: 'bg-surface text-ink', create: 'accent-solid', primary: 'accent-fill', plain: 'text-ink-2' } as const

/**
 * A round button with only an icon: plain (just the icon, for "remove" crosses), neutral (grey circle) or primary
 * (the confirm in a Yes / No pair) or raised (white, on a tinted box). The label is read out and shown on hover.
 */
export function IconButton({
  icon: Icon,
  label,
  className,
  spinning,
  size = 'md',
  variant = 'neutral',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: PhIcon; label: string; spinning?: boolean; size?: keyof typeof iconSizes; variant?: keyof typeof iconButtonStyles }) {
  const [box, icon] = iconSizes[size]
  return (
    <button type="button" {...p} aria-label={label} title={label} className={cx('pressable tap flex shrink-0 items-center justify-center rounded-full disabled:opacity-30', box, iconButtonStyles[variant], className)}>
      <Icon size={icon} weight={size === 'xs' ? 'bold' : 'regular'} className={cx(spinning && 'motion-safe:animate-spin')} />
    </button>
  )
}

/**
 * The round icon at the start of a row or card. Neutral by default; a `tone` when the icon means something
 * (attention, positive …); a `color` for a category, shown as a soft wash of it. Pass children instead of an icon
 * for a short label (a ticker).
 */
export function IconBadge({ icon: Icon, size = 'md', tone = 'neutral', color, children, className }: { icon?: PhIcon; size?: 'sm' | 'md' | 'lg'; tone?: Tone; color?: string; children?: ReactNode; className?: string }) {
  const box = size === 'sm' ? 'h-9 w-9' : size === 'lg' ? 'h-11 w-11' : 'h-10 w-10'
  const look = color ? undefined : tone === 'neutral' ? 'bg-control text-ink' : toneCls[tone]
  return (
    <span className={cx('flex shrink-0 items-center justify-center rounded-full', box, look, className)} style={color ? { background: `color-mix(in oklab, ${color} 14%, transparent)`, color } : undefined}>
      {Icon ? <Icon size={size === 'sm' ? 18 : size === 'lg' ? 22 : 20} /> : children}
    </span>
  )
}

/** A soft box that explains what applies to something ("Money you lent", "Moved between my accounts"), with an optional action. */
export function InfoBox({ icon: Icon, tone = 'neutral', title, children, action, className }: { icon?: PhIcon; tone?: Tone; title?: ReactNode; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex items-start gap-3 rounded-box p-4 text-label', tone === 'neutral' ? 'bg-surface-2' : toneCls[tone], className)}>
      {Icon && <Icon size={18} className="mt-0.5 shrink-0" />}
      <div className="min-w-0 flex-1">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={cx(tone === 'neutral' && 'text-ink-2', !!title && 'mt-0.5')}>{children}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  )
}

/** A blue text action: "Change amounts", "See all", "It wasn't". */
export function TextButton({ className, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...p} className={cx('link tap font-semibold text-accent', className)} />
}

/** "‹ More", "‹ Settings": the way back at the top of a page, named after where it goes. */
export function BackButton({ label, onClick, className }: { label: string; onClick: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} className={cx('link tap -ml-2 mb-1 flex items-center gap-1 rounded-full px-2 py-1 text-body text-accent', className)}>
      <CaretLeft size={16} weight="bold" /> {label}
    </button>
  )
}

/** The small grey label over a group of fields or chips ("Paid", "Also", "Your share"). */
export function FieldLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx('mb-2 px-1 text-small font-medium text-ink-2', className)}>{children}</p>
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block min-w-0 flex-1">
      <span className="ink-2 mb-1.5 block px-1 text-small font-medium">{label}</span>
      {children}
      {hint && <span className="ink-3 mt-1.5 block px-1 text-caption">{hint}</span>}
    </label>
  )
}

const inputCls =
  'w-full rounded-field border border-transparent bg-surface-2 px-4 py-3 text-input text-ink outline-none transition-[border-color,box-shadow] duration-quick hover:border-line-strong placeholder:text-ink-3 focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-soft)] disabled:opacity-60'

export function SearchField({ label, value, onChange, children }: {
  label: string
  value: string
  onChange: (value: string) => void
  children?: ReactNode
}) {
  return (
    <div className="flex min-h-11 items-center rounded-full bg-surface pl-4 ring-1 ring-inset ring-line-strong focus-within:ring-2 focus-within:ring-accent">
      <MagnifyingGlass size={18} className="ink-3 shrink-0" />
      <input className="min-w-0 flex-1 bg-transparent px-2 text-input outline-none" placeholder={label}
        aria-label={label} value={value} onChange={event => onChange(event.target.value)} />
      {value && <IconButton icon={X} variant="plain" label="Clear search" onClick={() => onChange('')} />}
      {children}
    </div>
  )
}

export function Input(p: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(inputCls, p.className)} />
}

export function Select(p: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={cx(inputCls, 'appearance-auto pr-3', p.className)} />
}

export function Textarea(p: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={cx(inputCls, 'resize-none', p.className)} />
}

/** Segmented control. The selection pill is a shared-layout element, so it glides between options. */
export function Segmented<T extends string>({ value, options, onChange, className }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; className?: string }) {
  const reducedMotion = useReducedMotion()
  const id = useId()
  return (
    <div className={cx('relative grid w-full max-w-lg rounded-full bg-control p-1', className)} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0,1fr))` }}>
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx('tap min-h-9 rounded-full wrap-anywhere text-small font-semibold transition-[color,opacity] duration-quick active:opacity-60', o.value === value ? 'text-ink' : 'text-ink-2 hover:text-ink')}
        >
          {o.value === value && <motion.span layoutId={reducedMotion ? undefined : `seg-${id}`} transition={MOVE} className="pointer-events-none absolute inset-0 rounded-full bg-surface shadow-[0_1px_3px_rgba(0,0,0,0.1)] dark:bg-white/12" />}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  )
}

function filterStyle(active = false, className?: string) {
  return cx(
    'pressable tap inline-flex min-h-9 min-w-11 max-w-full items-center justify-center gap-1.5 rounded-full px-2 text-small font-semibold transition-colors duration-quick sm:px-3.5',
    active ? 'bg-ink text-surface' : 'bg-surface text-ink ring-1 ring-line-strong',
    className,
  )
}

export function Chip({ active, children, onClick }: { active?: boolean; children: ReactNode; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={filterStyle(active)}>
      {children}
    </button>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode }) {
  const reducedMotion = useReducedMotion()
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="group tap flex w-full items-center justify-between gap-3 py-1 text-left text-body">
      <span>{label}</span>
      <span className={cx('flex h-7 w-12 shrink-0 rounded-full p-0.5 transition-[background-color,filter] duration-base group-hover:[filter:var(--hover-filter)] group-active:[filter:var(--press-filter)]', checked ? 'justify-end bg-positive' : 'justify-start bg-line-strong')}>
        <motion.span layout={!reducedMotion} transition={MOVE} className="h-6 w-6 rounded-full bg-white shadow" />
      </span>
    </button>
  )
}

// ---- Sheet ----------------------------------------------------------------------------------------

export function DetailAction({ title, children, info = false }: { title: string; children: ReactNode; info?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <TextButton className="flex min-h-11 items-center gap-2 text-label" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {info && <Info size={18} />} {title}
      </TextButton>
      <Sheet view half title={title} open={open} onClose={() => setOpen(false)}>
        <div className="space-y-3 text-label leading-relaxed">{children}</div>
      </Sheet>
    </>
  )
}

export function HistoryButton({ label, count, onClick }: { label: string; count: number; onClick: () => void }) {
  return (
    <button type="button" aria-haspopup="dialog" onClick={onClick} className="surface row mt-6 flex min-h-12 w-full items-center gap-2 rounded-card px-4 text-label">
      <span className="flex-1 text-left font-medium">{label}</span>
      <span className="ink-2 tabular">{count}</span>
      <CaretRight size={16} className="ink-2" />
    </button>
  )
}

type SheetProps = {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  half?: boolean
  view?: boolean
}

const openSheets: { dialog: HTMLElement; trigger: Element | null }[] = []
let originalOverflow = ''

/**
 * A window over the page: a centred dialog on wide screens. On phones, as on iPhone:
 * - a form fills the screen, with Cancel at the top left (its Save stays at the bottom, under the thumb);
 * - something only to look at (`view`) fills the screen, with Done at the top right;
 * - a short choice or short form (`half`) rises from the bottom only as tall as it needs, over the dimmed page.
 * Escape, Cancel, Done and a tap on the dimmed page close it.
 */
export function Sheet({ open, ...props }: SheetProps) {
  if (typeof document === 'undefined') return null
  return createPortal(
    <AnimatePresence>{open && <SheetContent {...props} />}</AnimatePresence>,
    document.body,
  )
}

/** AnimatePresence keeps this component mounted until its last exit animation finishes. */
function SheetContent({ onClose, title, children, half, view }: Omit<SheetProps, 'open'>) {
  const present = useIsPresent()
  const reducedMotion = useReducedMotion()
  const wide = typeof window !== 'undefined' && window.matchMedia('(min-width: 640px)').matches

  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<SheetProps['onClose'] | null>(onClose)
  closeRef.current = present ? onClose : null

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const sheet = { dialog, trigger: document.activeElement }
    openSheets.push(sheet)
    if (!dialog.contains(sheet.trigger)) dialog.focus({ preventScroll: true })

    // A picker can open over another sheet. Only the top sheet owns keyboard navigation.
    const onKey = (event: KeyboardEvent) => {
      if (openSheets.at(-1) !== sheet || event.defaultPrevented) return
      if (!closeRef.current) {
        if (event.key === 'Tab' || event.key === 'Escape') event.preventDefault()
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        closeRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const controls = Array.from(dialog.querySelectorAll<HTMLElement>('button, input, textarea, select, a[href], [tabindex]'))
        .filter((element) => element.tabIndex >= 0 && !element.closest('[inert]') && !element.matches(':disabled') && element.getClientRects().length)
      const first = controls[0]
      const last = controls.at(-1)
      const atEdge = document.activeElement === (event.shiftKey ? first : last)
      if (atEdge || document.activeElement === dialog || !dialog.contains(document.activeElement)) {
        event.preventDefault()
        const target = event.shiftKey ? last : first
        target?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    if (openSheets.length === 1) originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      const index = openSheets.indexOf(sheet)
      const successor = openSheets[index + 1]
      openSheets.splice(index, 1)
      if (!openSheets.length) document.body.style.overflow = originalOverflow

      // A new sheet may have opened from this one during its exit.
      if (successor) {
        if (dialog.contains(successor.trigger)) successor.trigger = sheet.trigger
        return
      }
      const trigger = sheet.trigger
      const parent = openSheets.at(-1)?.dialog
      if (trigger instanceof HTMLElement && trigger.isConnected && !dialog.contains(trigger)
          && (!parent || parent.contains(trigger))) {
        trigger.focus({ preventScroll: true })
      } else {
        parent?.focus({ preventScroll: true })
      }
    }
  }, [])

  const dialogProps = {
    ref: dialogRef,
    onClickCapture: present ? undefined : (event: React.MouseEvent) => {
      event.preventDefault()
      event.stopPropagation()
    },
  }

  return wide ? (
    <div
      {...dialogProps}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[60] flex items-center justify-center p-6"
    >
      <motion.div {...(reducedMotion ? {} : BACKDROP_FADE)} className="absolute inset-0 bg-black/40" onClick={onClose} />
      <motion.div
        {...(reducedMotion ? {} : DIALOG_POP)}
        className="relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-y-auto overflow-x-hidden overscroll-contain rounded-dialog bg-surface px-5 pb-6 shadow-[var(--shadow-float)]"
      >
        <div className="sticky top-0 z-20 -mx-5 mb-3 rounded-t-dialog bg-surface px-5 pb-2 pt-4">
          <div className="flex items-center justify-between">
            <h3 className="text-subheading font-semibold">{title}</h3>
            <button type="button" onClick={onClose} className="pressable tap flex h-8 w-8 items-center justify-center rounded-full bg-surface-2 text-ink-2 hover:text-ink" aria-label="Close">
              <X size={15} weight="bold" />
            </button>
          </div>
        </div>
        <div className="flex flex-1 flex-col">{children}</div>
      </motion.div>
    </div>
  ) : half ? (
    <motion.div
      {...dialogProps}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[60] flex flex-col justify-end"
      initial={reducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: reducedMotion ? { duration: 0 } : SHEET_SLIDE.exit.transition }}
      transition={reducedMotion ? { duration: 0 } : QUICK}
    >
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <motion.div
        {...(reducedMotion ? {} : SHEET_SLIDE)}
        className="relative flex max-h-[85dvh] flex-col overflow-y-auto overflow-x-hidden overscroll-contain rounded-t-dialog bg-surface px-5 pb-safe shadow-[var(--shadow-float)]"
      >
        <div className="sticky top-0 z-20 -mx-5 bg-surface px-5">
          <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-line-strong" aria-hidden />
          <SheetBar title={title} onClose={onClose} view={view} />
        </div>
        <div className="flex flex-col pb-3">{children}</div>
      </motion.div>
    </motion.div>
  ) : (
    <motion.div
      {...dialogProps} tabIndex={-1} role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[60] flex flex-col overflow-y-auto overflow-x-hidden overscroll-contain bg-surface px-5 pb-safe"
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reducedMotion ? undefined : { opacity: 0, y: 8, transition: QUICK }}
      transition={BASE}
    >
      {/* kept in view while the window scrolls */}
      <div className="sticky top-0 z-20 -mx-5 bg-surface px-5 pt-[max(env(safe-area-inset-top),0.5rem)]">
        <SheetBar title={title} onClose={onClose} view={view} />
      </div>
      {/* fills the rest of the screen, so a form can keep its button at the bottom (mt-auto) */}
      <div className="flex flex-1 flex-col">{children}</div>
    </motion.div>
  )
}

/** A phone sheet's top bar: Cancel on the left (or Done on the right, for a view) and the title between. */
function SheetBar({ title, onClose, view }: { title: string; onClose: () => void; view?: boolean }) {
  const close = (label: string, className: string) => (
    <button type="button" onClick={onClose} className={cx('link tap text-body text-accent', className)}>
      {label}
    </button>
  )
  return (
    <header className="mb-3 grid min-h-12 grid-cols-[1fr_minmax(0,auto)_1fr] items-center gap-2">
      {view ? <span /> : close('Cancel', 'justify-self-start')}
      <h1 className="text-center text-title font-semibold wrap-anywhere">{title}</h1>
      {view && close('Done', 'justify-self-end font-semibold')}
    </header>
  )
}

// ---- Pills and dropdowns -----------------------------------------------------------------------------

/** The round, 44px-tall pill that choices and pickers share: filled when on (or open), grey otherwise. */
export const pill = (on: boolean, className?: string) =>
  cx(
    'pressable flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-label font-medium transition-colors duration-quick',
    on ? 'bg-ink text-bg' : 'bg-control text-ink',
    className,
  )

export type DropdownOption<T> = { value: T; label: string; detail?: string; icon?: ReactNode; group?: string }

/** Both pickers open toward their trigger. A closing panel must not accept a second choice. */
export function PickerPanel({ above, zoom = false, ...props }: ComponentProps<typeof motion.div> & { above: boolean; zoom?: boolean }) {
  const present = useIsPresent()
  const reducedMotion = useReducedMotion()
  const offset = above ? 4 : -4
  return (
    <motion.div
      {...props}
      inert={!present}
      initial={reducedMotion ? false : { opacity: 0, y: offset, scale: zoom ? 0.97 : 1 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reducedMotion ? undefined : { opacity: 0, y: zoom ? 0 : offset, scale: zoom ? 0.97 : 1, transition: QUICK }}
      transition={zoom ? BASE : QUICK}
    />
  )
}

/**
 * A pill that opens a list of choices right under it (or above, when there's no room below): one tap to pick,
 * a tick on the current one. Long lists get a search box. Escape, a tap outside or picking closes it; arrow keys
 * and Enter work with a keyboard. The list is drawn over everything, so a scrolling sheet can't clip it.
 */
export function Dropdown<T extends string | number>({
  value,
  options,
  onChange,
  label,
  children,
  compact = false,
  selected = false,
  searchFrom = 9,
  className,
}: {
  value: T | undefined
  options: DropdownOption<T>[]
  onChange: (v: T) => void
  /** What the list is for, for screen readers ("Account"). */
  label: string
  /** What the pill shows. */
  children: ReactNode
  /** Show a search box from this many options. */
  compact?: boolean
  selected?: boolean
  searchFrom?: number
  /** Extra classes for the pill, e.g. a maximum width (the whole row's width when not given). */
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [place, setPlace] = useState<{ left: number; top?: number; bottom?: number; width: number; maxHeight: number } | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const id = useId()

  const q = query.trim().toLowerCase()
  const shown = q ? options.filter((o) => o.label.toLowerCase().includes(q) || o.detail?.toLowerCase().includes(q)) : options
  const searchable = options.length >= searchFrom

  const close = (focusBack = true) => {
    setOpen(false)
    setQuery('')
    if (focusBack) trigger.current?.focus({ preventScroll: true })
  }
  const pick = (o: DropdownOption<T>) => {
    onChange(o.value)
    close()
  }

  // Where to draw it: under the pill if there's room, otherwise above; never past the screen's 16px gutters.
  // Scrolling the list itself moves nothing, and an unchanged place isn't set again (no redraw while scrolling).
  const measure = (e?: Event) => {
    if (e?.target instanceof Node && panel.current?.contains(e.target)) return
    const r = trigger.current?.getBoundingClientRect()
    if (!r) return
    const vw = window.innerWidth
    const vh = window.innerHeight
    const width = Math.min(Math.max(r.width, 260), 340, vw - 32)
    const left = Math.min(Math.max(16, r.left), vw - 16 - width)
    const below = vh - r.bottom - 16
    const above = r.top - 16
    const up = below < 260 && above > below
    const maxHeight = Math.min(up ? above : below, 420) - 8
    const next = up ? { left, bottom: vh - r.top + 8, width, maxHeight } : { left, top: r.bottom + 8, width, maxHeight }
    setPlace((p) => (p && p.left === next.left && p.top === next.top && p.bottom === next.bottom && p.width === next.width && p.maxHeight === next.maxHeight ? p : next))
  }
  useLayoutEffect(() => {
    if (!open) return
    measure()
    setActive(Math.max(0, options.findIndex((o) => o.value === value)))
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const drawn = open && place != null
  useEffect(() => {
    if (!drawn) return
    // On a phone the keyboard would cover the list, so the search box is only focused with a mouse or keyboard.
    const fine = window.matchMedia('(pointer: fine)').matches
    ;(searchable && fine ? panel.current?.querySelector('input') : list.current)?.focus({ preventScroll: true })
    const outside = (e: PointerEvent) => {
      const t = e.target as Node
      if (!panel.current?.contains(t) && !trigger.current?.contains(t)) close(false)
    }
    // Escape closes only the list, not the sheet underneath (which listens on document).
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close()
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', key, true)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('keydown', key, true)
    }
  }, [drawn]) // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the highlighted row in view while moving with the arrow keys.
  useEffect(() => {
    list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === 'ArrowDown') setActive((i) => Math.min(i + 1, shown.length - 1))
    else if (e.key === 'ArrowUp') setActive((i) => Math.max(i - 1, 0))
    else if (e.key === 'Home') setActive(0)
    else if (e.key === 'End') setActive(shown.length - 1)
    else if (e.key === 'Enter' && shown[active]) pick(shown[active])
    else if (e.key === 'Tab') {
      // Resume native tab order at the trigger, not at the end of the portal.
      close()
      return
    }
    else return
    e.preventDefault()
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        onClick={() => (open ? close() : setOpen(true))}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault()
            setOpen(true)
          }
        }}
        className={compact ? filterStyle(open || selected, className) : pill(open, className ?? 'max-w-full')}
      >
        <span className="flex min-w-0 items-center gap-2 wrap-anywhere">{children}</span>
        <CaretDown size={12} weight="bold" className={cx('shrink-0 transition-transform duration-quick', open ? 'rotate-180' : 'opacity-50')} />
      </button>
      {createPortal(
        <AnimatePresence>
          {open && place && (
            <PickerPanel
              zoom
              above={place.bottom != null}
              ref={panel}
              className="fixed z-[70] flex flex-col overflow-hidden rounded-card border border-line bg-surface shadow-[var(--shadow-float)]"
              style={{ ...place, transformOrigin: place.top != null ? 'top left' : 'bottom left' }}
              onKeyDown={onKeyDown}
            >
              {searchable && (
                <label className="flex shrink-0 items-center gap-2 border-b border-line px-3">
                  <MagnifyingGlass size={16} className="ink-3 shrink-0" />
                  <input
                    value={query}
                    onChange={(e) => (setQuery(e.target.value), setActive(0))}
                    placeholder="Search"
                    aria-label={`Search ${label.toLowerCase()}`}
                    aria-controls={`${id}-list`}
                    aria-activedescendant={shown[active] ? `${id}-${active}` : undefined}
                    className="h-11 min-w-0 flex-1 bg-transparent text-input outline-none placeholder:text-ink-3"
                  />
                </label>
              )}
              <div
                ref={list}
                id={`${id}-list`}
                role="listbox"
                aria-label={label}
                tabIndex={-1}
                aria-activedescendant={shown[active] ? `${id}-${active}` : undefined}
                className="overflow-y-auto overscroll-contain py-1.5 outline-none"
              >
                {shown.length === 0 && <p className="ink-2 px-4 py-3 text-label">Nothing matches “{query}”</p>}
                {shown.map((o, i) => {
                  const on = o.value === value
                  return (
                    <div key={String(o.value)}>
                      {o.group && o.group !== shown[i - 1]?.group && (
                        <p className={cx('ink-3 px-4 pb-1 text-caption font-medium', i > 0 ? 'pt-3' : 'pt-1.5')}>{o.group}</p>
                      )}
                      <div
                        id={`${id}-${i}`}
                        data-i={i}
                        role="option"
                        aria-selected={on}
                        onClick={() => pick(o)}
                        onPointerMove={() => setActive(i)}
                        className={cx('row flex min-h-11 cursor-pointer items-center gap-3 px-4 py-2', i === active && 'bg-[var(--hover)]')}
                      >
                        {o.icon && <span className="flex w-5 shrink-0 justify-center">{o.icon}</span>}
                        <span className="min-w-0 flex-1">
                          <span className={cx('block truncate text-body', on && 'font-semibold')}>{o.label}</span>
                          {o.detail && <span className="ink-2 block truncate text-small">{o.detail}</span>}
                        </span>
                        {on && <Check size={16} weight="bold" className="shrink-0 text-accent" />}
                      </div>
                    </div>
                  )
                })}
              </div>
            </PickerPanel>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}

// ---- Data display ---------------------------------------------------------------------------------

/** What a colour means (principles §2.3): good or money in, a problem or money out, needs attention soon, tappable. */
export type Tone = 'neutral' | 'positive' | 'negative' | 'attention' | 'accent'
export const toneCls: Record<Tone, string> = {
  neutral: 'tint-neutral',
  positive: 'tint-positive',
  negative: 'tint-negative',
  attention: 'tint-attention',
  accent: 'tint-accent',
}

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-micro font-semibold', toneCls[tone], className)}>{children}</span>
}

/** Change vs a previous value. `goodWhenUp` flips the colour meaning (spending up = bad). */
export function Delta({ now, before, goodWhenUp = true }: { now: number; before: number; goodWhenUp?: boolean }) {
  if (!before) return null
  const pct = Math.round(((now - before) / Math.abs(before)) * 100)
  if (!isFinite(pct)) return null
  const up = pct > 0
  const good = pct === 0 ? true : up === goodWhenUp
  return (
    <Badge tone={pct === 0 ? 'neutral' : good ? 'positive' : 'negative'}>
      {up ? '↑' : pct < 0 ? '↓' : '→'} {Math.abs(pct)}%
    </Badge>
  )
}

export function Empty({ icon: Icon, title, children, action }: { icon?: PhIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="surface flex flex-col items-center rounded-card px-6 py-10 text-center">
      {Icon && (
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-box bg-accent-soft text-accent">
          <Icon size={26} />
        </div>
      )}
      <p className="text-title font-semibold">{title}</p>
      {children && <div className="ink-2 mt-1 max-w-xs text-label">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

/** Static placeholder blocks while loading (no looping animation). */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('rounded-box bg-surface-2', className)} />
}

export function PageSkeleton() {
  return (
    <div className="space-y-4 pt-4">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-40 w-full rounded-card" />
      <Skeleton className="h-24 w-full rounded-card" />
      <Skeleton className="h-64 w-full rounded-card" />
    </div>
  )
}

/** Show the current value on mount. Only subsequent changes move the fill. */
export function Meter({ pct, color, status, className }: { pct: number; color?: string; status?: boolean; className?: string }) {
  const percent = Math.max(0, Math.min(100, pct))
  const backgroundColor = status ? statusColor(percent) : (color ?? 'var(--ink)')
  return (
    <div className={cx('h-1.5 w-full overflow-hidden rounded-full bg-surface-2', className)}>
      <div
        className="h-full origin-left rounded-full transition-[transform,background-color] duration-base ease-standard motion-reduce:transition-none"
        style={{ backgroundColor, transform: `scaleX(${percent / 100})` }}
      />
    </div>
  )
}

export const statusColor = (pct: number) => (pct >= 75 ? 'var(--negative)' : pct >= 40 ? 'var(--attention)' : 'var(--positive)')

export function Amount({ value, direction, className, muted }: { value: number; direction?: 'DEBIT' | 'CREDIT'; className?: string; muted?: boolean }) {
  const color = muted ? 'text-ink-3' : direction === 'CREDIT' ? 'text-positive' : ''
  return (
    <span className={cx('tabular font-semibold tracking-tight', color, className)}>
      {direction === 'CREDIT' ? '+' : direction === 'DEBIT' ? '−' : ''}
      {money(value).replace('-', '')}
    </span>
  )
}

/** Emphasise a changed figure without animating the number or flashing on mount. */
export function ChangedValue({ value, children }: { value: number; children: ReactNode }) {
  const target = useRef<HTMLSpanElement>(null)
  const previous = useRef(value)
  useEffect(() => {
    const changed = value !== previous.current
    previous.current = value
    if (!changed || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const flash = target.current?.animate(
      [{ backgroundColor: 'var(--accent-soft)' }, { backgroundColor: 'transparent' }],
      { duration: 250, easing: 'ease-out' },
    )
    return () => flash?.cancel()
  }, [value])
  return <span ref={target} className="rounded-field">{children}</span>
}

/** Headline currency figure: big, tight, with quiet paise. Pass `paise={false}` for whole rupees. */
export function BigMoney({ value, className, paise = true }: { value: number; className?: string; paise?: boolean }) {
  const abs = Math.abs(value)
  const s = paise ? money(abs) : money0(abs)
  const [whole, frac] = s.split('.')
  return (
    <span className={cx('display wrap-anywhere', className)}>
      {value < 0 && '−'}
      {whole}
      {paise && frac && <span className="ink-3">.{frac}</span>}
    </span>
  )
}

/** Initials on a neutral circle. */
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')
  return (
    <div className="flex shrink-0 items-center justify-center rounded-full bg-surface-2 font-semibold text-ink-2" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {initials}
    </div>
  )
}

export function QueryError({ error, retry }: { error: unknown; retry: () => void }) {
  if (!error) return null
  return (
    <div role="alert" className="my-3 space-y-2">
      <ErrorText error={error} />
      <Button variant="secondary" onClick={retry}>Try again</Button>
    </div>
  )
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null
  return <p role="alert" className="anim-pop rounded-box bg-[color-mix(in_oklab,var(--negative)_12%,transparent)] px-4 py-3 text-label text-negative">{(error as Error).message}</p>
}

export function Notice({ children, tone = 'positive' }: { children: ReactNode; tone?: Tone }) {
  return <p role="status" className={cx('anim-pop rounded-box px-4 py-3 text-label', toneCls[tone])}>{children}</p>
}

/**
 * Wraps a page that belongs to an optional feature: a placeholder while settings load, a short "turned off"
 * note (with a way to switch it back on) when it's off, otherwise the page.
 */
export function FeatureGate({ on, name, children }: { on: boolean | undefined; name: string; children: ReactNode }) {
  const nav = useNavigate()
  if (on === undefined) return <PageSkeleton />
  if (!on)
    return (
      <Page>
        <PageHeader back={MORE} title={name} />
        <Empty title={`${name} is turned off`} action={<Button variant="secondary" onClick={() => nav('/settings/features')}>Open Settings</Button>}>
          Switch it on under Settings → Features.
        </Empty>
      </Page>
    )
  return <>{children}</>
}

/** One row in a list of things you could do (a transaction's More list): icon, label, chevron. */
export function MoreRow({ icon: Icon, onClick, children, tone }: { icon: PhIcon; onClick: () => void; children: ReactNode; tone?: 'danger' }) {
  return (
    <button type="button" onClick={onClick} className={cx('row flex w-full items-center gap-3 px-4 py-3.5 text-left text-body', tone === 'danger' && 'text-negative')}>
      <Icon size={19} className={tone === 'danger' ? undefined : 'ink-2'} />
      <span className="min-w-0 flex-1">{children}</span>
      {tone !== 'danger' && <CaretRight size={15} className="ink-3" />}
    </button>
  )
}

/**
 * Asks before something that can't be undone, in place: the trigger is swapped for the question with Cancel and
 * the action. Not a browser pop-up (confirm()), which Safari and the installed app can block without a word.
 *
 * @param children renders the trigger; call the function it's given to ask
 */
export function Confirm({ ask, yes, onYes, busy, className, children }: { ask: ReactNode; yes: string; onYes: () => void; busy?: boolean; className?: string; children: (ask: () => void) => ReactNode }) {
  const [asking, setAsking] = useState(false)
  if (!asking) return <>{children(() => setAsking(true))}</>
  return (
    <div className={cx('anim-pop flex w-full flex-wrap items-center gap-2', className)}>
      <span className="min-w-0 grow basis-40 text-label">{ask}</span>
      <Button type="button" size="sm" variant="secondary" onClick={() => setAsking(false)}>
        Cancel
      </Button>
      <Button type="button" size="sm" variant="danger" disabled={busy} onClick={onYes}>
        {yes}
      </Button>
    </div>
  )
}

/**
 * Extra fields that open in place (More details, More): the height animates, so a sheet grows smoothly instead of
 * jumping. Closed, nothing is rendered.
 */
export function Fold({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {open && <FoldContent>{children}</FoldContent>}
    </AnimatePresence>
  )
}

/** Keep the exit visible without letting focus move into the closing fields. */
function FoldContent({ children }: { children: ReactNode }) {
  const reducedMotion = useReducedMotion()
  const present = useIsPresent()
  return (
    <motion.div
      inert={!present}
      initial={reducedMotion ? false : { height: 0, opacity: 0, overflow: 'hidden' }}
      animate={{ height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' } }}
      exit={reducedMotion ? undefined : { height: 0, opacity: 0, overflow: 'hidden' }}
      transition={BASE}
    >
      {children}
    </motion.div>
  )
}
