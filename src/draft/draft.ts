import { z } from 'zod'
import { billDraft } from '../../shared/contracts/bill.ts'

/** What a person has told us so far. It never holds the bill file itself. */
export const draftSchema = z.strictObject({
  version: z.literal(1),
  savedAt: z.iso.datetime(),
  bill: z.strictObject({ facts: billDraft, hasSolar: z.boolean() }).nullable(),
  address: z.string().max(200),
  addressConfirmed: z.boolean(),
  hasPanels: z.enum(['yes', 'no', 'unsure']).nullable(),
  panelCount: z.number().int().min(0).max(200).nullable(),
  program: z
    .strictObject({
      version: z.enum(['nem1', 'nem2', 'solar-billing']),
      decidedBy: z.enum(['bill', 'answer', 'assumed']),
    })
    .nullable(),
  habits: z.strictObject({
    airConditioning: z.boolean(),
    dryerLoads: z.number().int().min(0).max(30),
    dishwasherRuns: z.number().int().min(0).max(30),
    ev: z.enum(['yes', 'planning', 'no']).nullable(),
    weeklyMiles: z.number().min(0).max(5000).nullable(),
    charging: z.enum(['day', 'evening', 'night']).nullable(),
    battery: z.boolean(),
  }),
  habitsConfirmed: z.boolean(),
})
export type Draft = z.infer<typeof draftSchema>
export type Habits = Draft['habits']
type Bill = NonNullable<Draft['bill']>
type Program = NonNullable<Draft['program']>

export const emptyDraft = (): Draft => ({
  version: 1,
  savedAt: new Date().toISOString(),
  bill: null,
  address: '',
  addressConfirmed: false,
  hasPanels: null,
  panelCount: null,
  program: null,
  habits: {
    airConditioning: false,
    dryerLoads: 0,
    dishwasherRuns: 0,
    ev: null,
    weeklyMiles: null,
    charging: null,
    battery: false,
  },
  habitsConfirmed: false,
})

export type DraftAction =
  | { type: 'bill'; bill: Bill; program: Program['version'] | null }
  | { type: 'address'; address: string; confirmed: boolean }
  | { type: 'panels'; hasPanels: NonNullable<Draft['hasPanels']> }
  | { type: 'count'; count: number }
  | { type: 'program'; program: Program }
  | { type: 'habits'; habits: Partial<Habits>; confirmed: boolean }
  | { type: 'reset' }

const sameAddress = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase()

/** Applies one answer and clears only the answers that depended on the old one. */
export function reduceDraft(draft: Draft, action: DraftAction): Draft {
  const next = { ...draft, savedAt: new Date().toISOString() }
  switch (action.type) {
    case 'reset':
      return emptyDraft()
    case 'bill':
      return {
        ...emptyDraft(),
        bill: action.bill,
        address: action.bill.facts.address ?? '',
        hasPanels: action.bill.hasSolar ? 'yes' : null,
        program: action.program && {
          version: action.program,
          decidedBy: 'bill',
        },
      }
    case 'address':
      return {
        ...next,
        address: action.address,
        addressConfirmed: action.confirmed,
        panelCount: sameAddress(draft.address, action.address)
          ? draft.panelCount
          : null,
      }
    case 'panels':
      return action.hasPanels === 'no'
        ? { ...next, hasPanels: 'no', panelCount: null, program: null }
        : { ...next, hasPanels: action.hasPanels }
    case 'count':
      return {
        ...next,
        panelCount: action.count,
        program: action.count ? draft.program : null,
      }
    case 'program':
      return { ...next, program: action.program }
    case 'habits':
      return {
        ...next,
        habits: { ...draft.habits, ...action.habits },
        habitsConfirmed: action.confirmed,
      }
  }
}
