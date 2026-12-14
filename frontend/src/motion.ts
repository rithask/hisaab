import { useSyncExternalStore } from 'react'

const reducedMotion = typeof window === 'undefined' ? null : window.matchMedia('(prefers-reduced-motion: reduce)')

function subscribe(listener: () => void) {
  reducedMotion?.addEventListener('change', listener)
  return () => reducedMotion?.removeEventListener('change', listener)
}

/** Update mounted controls too when the system preference changes. */
export function useReducedMotion() {
  return useSyncExternalStore(subscribe, () => !!reducedMotion?.matches, () => true)
}

/** A brief tint draws attention to new information without delaying it. */
export function highlightChange(element: HTMLElement | null) {
  if (!element || reducedMotion?.matches) return
  const animation = element.animate(
    [{ backgroundColor: 'var(--accent-soft)' }, { backgroundColor: 'transparent' }],
    { duration: 250, easing: 'ease-out' },
  )
  return () => animation.cancel()
}

/**
 * The app's motion, in one place (docs/principles.md §2). The CSS side is duration-quick / duration-base and
 * ease-standard in index.css; these are the same values for motion components.
 */

/** Starts fast, settles gently: for everything that appears, fades or folds. */
export const EASE = [0.22, 1, 0.36, 1] as const

/** 120ms: colour changes and dismissals. */
export const QUICK = { duration: 0.12, ease: EASE }

/** 180ms: things appearing (windows, folds, notices). */
export const BASE = { duration: 0.18, ease: EASE }

/** The backdrop fades while the centred dialog rises into place. */
export const BACKDROP_FADE = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  transition: BASE,
  exit: { opacity: 0, transition: QUICK },
}

export const DIALOG_POP = {
  initial: { opacity: 0, y: 16, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  transition: BASE,
  exit: { opacity: 0, y: 8, scale: 0.98, transition: QUICK },
}

/** Limit travel independently of sheet height. Ease away as the sheet fades out. */
export const SHEET_SLIDE = {
  initial: { transform: 'translateY(36px)' },
  animate: { transform: 'translateY(0px)' },
  transition: { ...BASE, ease: [0.22, 0.45, 0.32, 1] as const },
  exit: { transform: 'translateY(36px)', transition: { ...QUICK, ease: 'easeInOut' as const } },
}

/** 250ms spring without bounce: things moving from one place to another (a switch's knob, the selected tab). */
export const MOVE = { type: 'spring', duration: 0.25, bounce: 0 } as const
