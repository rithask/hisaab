import { X } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { IconButton, Sheet } from './ui'

export function useWideLayout() {
  const [wide, setWide] = useState(false)
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1280px)')
    const update = () => setWide(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  return wide
}

/** Keep the list available while inspecting a row. Editing still uses the usual modal sheet. */
export function DetailPanel({
  title,
  open,
  onClose,
  children,
  half,
}: {
  title: string
  open: boolean
  onClose: () => void
  children: ReactNode
  half?: boolean
}) {
  const wide = useWideLayout()
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!open || !wide) return
    const trigger = document.activeElement
    panel.current?.focus({ preventScroll: true })
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [open, wide])

  if (!wide)
    return (
      <Sheet open={open} view half={half} title={title} onClose={onClose}>
        {children}
      </Sheet>
    )
  if (!open) return null
  return (
    <aside
      ref={panel}
      tabIndex={-1}
      aria-label={title}
      data-detail
      onKeyDown={(event) => {
        if (event.key === 'Escape' && event.currentTarget.contains(event.target as Node)) onClose()
      }}
      className="anim-pop surface sticky top-5 max-h-[90dvh] min-w-0 self-start overflow-y-auto rounded-card px-5 pb-5"
    >
      <div className="sticky top-0 z-10 mb-3 flex items-center justify-between gap-2 bg-surface py-3">
        <h2 className="min-w-0 break-words text-title font-semibold">{title}</h2>
        <IconButton icon={X} label="Close" onClick={onClose} />
      </div>
      {children}
    </aside>
  )
}
