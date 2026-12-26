import type { Transition } from 'motion/react'

/**
 * Shared physics presets for saha v3.
 * Tuned for responsive, tactile Apple-style motion—never slow or theatrical.
 */
export const SPRING_SNAPPY: Transition = {
  type: 'spring',
  stiffness: 440,
  damping: 32,
  mass: 0.75,
}

export const SPRING_LIQUID: Transition = {
  type: 'spring',
  stiffness: 360,
  damping: 28,
  mass: 0.8,
}

export const SPRING_SOFT: Transition = {
  type: 'spring',
  stiffness: 280,
  damping: 26,
  mass: 0.9,
}

export const EASE_OUT_FAST: Transition = {
  duration: 0.2,
  ease: [0.16, 1, 0.3, 1],
}

export const PAGE_TRANSITION_VARIANTS = {
  initial: { opacity: 0, y: 6, scale: 0.994 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -4, scale: 0.996 },
}
