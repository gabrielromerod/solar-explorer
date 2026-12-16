import { z } from 'zod'
import { billDraft } from '../../shared/contracts/bill.ts'
import {
  approvalSchema,
  decideProgram,
  noApproval,
  solarVersion,
  type Approval,
  type SolarProgram,
} from '../../shared/insights/nem.ts'

const billSchema = z.strictObject({
  facts: billDraft,
  hasSolar: z.boolean(),
  program: solarVersion.nullable(),
})
const habitsSchema = z.strictObject({
  airConditioning: z.boolean(),
  dryerLoads: z.number().int().min(0).max(30),
  dishwasherRuns: z.number().int().min(0).max(30),
  ev: z.enum(['yes', 'planning', 'no']).nullable(),
  weeklyMiles: z.number().min(0).max(5000).nullable(),
  charging: z.enum(['day', 'evening', 'night']).nullable(),
  battery: z.boolean().nullable(),
})

/** What a person has told us so far. It never holds the bill file itself. */
export const draftSchema = z.strictObject({
  version: z.literal(1),
  savedAt: z.iso.datetime(),
  bill: billSchema.nullable(),
  /** The address the person confirmed. */
  address: z.string().max(200).nullable(),
  /** A different address being typed, or null to use the one on the bill. */
  typedAddress: z.string().max(200).nullable(),
  hasPanels: z.enum(['yes', 'no', 'unsure']).nullable(),
  panelCount: z.number().int().min(0).max(200).nullable(),
  approval: approvalSchema,
  habits: habitsSchema,
  habitsConfirmed: z.boolean(),
})
export type Draft = z.infer<typeof draftSchema>
export type Habits = z.infer<typeof habitsSchema>
export type DraftBill = z.infer<typeof billSchema>

export const emptyDraft = (): Draft => ({
  version: 1,
  savedAt: new Date().toISOString(),
  bill: null,
  address: null,
  typedAddress: null,
  hasPanels: null,
  panelCount: null,
  approval: noApproval,
  habits: {
    airConditioning: false,
    dryerLoads: 0,
    dishwasherRuns: 0,
    ev: null,
    weeklyMiles: null,
    charging: null,
    battery: null,
  },
  habitsConfirmed: false,
})

export type DraftAction =
  | { type: 'bill'; bill: DraftBill }
  | { type: 'type-address'; text: string | null }
  | { type: 'address'; address: string }
  | { type: 'panels'; hasPanels: NonNullable<Draft['hasPanels']> }
  | { type: 'count'; count: number }
  | { type: 'approval'; answers: Partial<Approval> }
  | { type: 'habits'; habits: Partial<Habits> }
  | { type: 'confirm-habits' }
  | { type: 'reset' }

export const sameAddress = (a: string, b: string) =>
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
        hasPanels: action.bill.hasSolar ? 'yes' : null,
      }
    case 'type-address':
      return { ...next, typedAddress: action.text }
    case 'address': {
      const moved =
        draft.address !== null && !sameAddress(draft.address, action.address)
      return {
        ...next,
        address: action.address.trim(),
        panelCount: moved ? null : draft.panelCount,
      }
    }
    case 'panels':
      return action.hasPanels === 'no'
        ? { ...next, hasPanels: 'no', panelCount: null, approval: noApproval }
        : { ...next, hasPanels: action.hasPanels }
    case 'count':
      return { ...next, panelCount: action.count }
    case 'approval': {
      const restart =
        action.answers.approved !== undefined &&
        action.answers.approved !== draft.approval.approved
      return {
        ...next,
        approval: {
          ...(restart ? noApproval : draft.approval),
          ...action.answers,
        },
      }
    }
    case 'habits':
      return { ...next, habits: { ...draft.habits, ...action.habits } }
    case 'confirm-habits':
      return { ...next, habitsConfirmed: true }
  }
}

/** Whether this home has panels, as far as the answers say. */
export const hasSolar = (draft: Draft) =>
  draft.hasPanels !== 'no' && draft.panelCount !== 0

/** The credit rules for this home. The bill wins over a remembered date. */
export function programOf(draft: Draft): SolarProgram | null {
  if (!hasSolar(draft)) return null
  return draft.bill?.program
    ? { version: draft.bill.program, decidedBy: 'bill' }
    : decideProgram(draft.approval)
}
