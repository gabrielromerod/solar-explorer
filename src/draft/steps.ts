import type { Draft } from './draft.ts'

export type Step = 'bill' | 'address' | 'roof' | 'solar' | 'habits' | 'summary'

/**
 * The steps this home needs. Solar steps stay in the list until an answer rules
 * them out, so progress can jump ahead but never falls back.
 */
export function stepsFor(draft: Draft): Step[] {
  const roof = draft.hasPanels !== 'no'
  const program =
    roof && draft.panelCount !== 0 && draft.program?.decidedBy !== 'bill'
  return [
    'bill',
    'address',
    ...(roof ? (['roof'] as const) : []),
    ...(program ? (['solar'] as const) : []),
    'habits',
    'summary',
  ]
}

function isDone(draft: Draft, step: Step) {
  switch (step) {
    case 'bill':
      return draft.bill !== null
    case 'address':
      return draft.addressConfirmed && draft.hasPanels !== null
    case 'roof':
      return draft.panelCount !== null
    case 'solar':
      return draft.program !== null
    case 'habits':
      return draft.habitsConfirmed
    case 'summary':
      return false
  }
}

/** The first step that still needs an answer. */
export function nextStep(draft: Draft): Step {
  return stepsFor(draft).find((step) => !isDone(draft, step)) ?? 'summary'
}

/** A step opens when the home needs it and every step before it is complete. */
export function canOpen(draft: Draft, step: Step) {
  const steps = stepsFor(draft)
  return (
    steps.includes(step) &&
    steps.indexOf(step) <= steps.indexOf(nextStep(draft))
  )
}

export function progress(draft: Draft, step: Step) {
  const steps = stepsFor(draft)
  return { current: steps.indexOf(step) + 1, total: steps.length }
}
