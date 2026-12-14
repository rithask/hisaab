/**
 * The app's motion, in one place (docs/principles.md §2.1). The CSS side is duration-quick / duration-base and
 * ease-standard in index.css; these are the same values for motion components.
 */

/** Starts fast, settles gently: for everything that appears, fades or folds. */
export const EASE = [0.22, 1, 0.36, 1] as const

/** 120ms: press feedback, colour changes, things leaving. */
export const QUICK = { duration: 0.12, ease: EASE }

/** 180ms: things appearing (windows, folds, notices). */
export const BASE = { duration: 0.18, ease: EASE }

/** A mobile bottom sheet and its backdrop share the same timing. */
export const BOTTOM_SHEET = {
  // A full-height slide needs a gentler start than a small control. Settle on arrival,
  // then accelerate offscreen on dismissal so the backdrop never lingers alone.
  enter: { duration: 0.22, ease: [0.24, 0.32, 0.36, 1] as const },
  exit: { duration: 0.16, ease: [0.32, 0, 0.72, 0.62] as const },
}

/** 250ms spring without bounce: things moving from one place to another (a switch's knob, the selected tab). */
export const MOVE = { type: 'spring', duration: 0.25, bounce: 0 } as const
