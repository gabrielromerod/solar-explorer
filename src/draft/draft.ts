import { z } from 'zod'
import {
  homeAnswers,
  homeLocation,
  type Approval,
  type Habits,
  type Position,
  type SavedHome,
  type SolarProgram,
} from '../../shared/contracts/home.ts'
import { billReading, type BillReading } from '../../shared/contracts/bill.ts'
import {
  decideProgram,
  noApproval,
  noHabits,
} from '../../shared/insights/nem.ts'
import { samePlace } from '../homes/samePlace.ts'

/** What a person has told us so far. It never holds the bill file itself. */
export const draftSchema = z.strictObject({
  version: z.literal(2),
  savedAt: z.iso.datetime(),
  /** The home's ID from the start, so two tabs can't save it twice. */
  homeId: z.uuid(),
  /** The last version saved to an account, and the draft it came from. */
  saved: z
    .strictObject({ revision: z.int().positive(), at: z.string() })
    .nullable(),
  bill: billReading.nullable(),
  /** The address the person confirmed. */
  address: z.string().max(200).nullable(),
  /** Where Google found it. Null when the person went on without a map. */
  placeId: homeLocation.shape.placeId.nullable().default(null),
  center: homeLocation.shape.center.nullable().default(null),
  /** When Google gave us the center, because it can't be kept for long. */
  locatedAt: z.iso.datetime().nullable().default(null),
  /** A different address being typed, or null to use the one on the bill. */
  typedAddress: z.string().max(200).nullable(),
  ...homeAnswers.shape,
  habitsConfirmed: z.boolean(),
})
export type Draft = z.infer<typeof draftSchema>
export type { Habits }

export const emptyDraft = (): Draft => ({
  version: 2,
  savedAt: new Date().toISOString(),
  homeId: crypto.randomUUID(),
  saved: null,
  bill: null,
  address: null,
  placeId: null,
  center: null,
  locatedAt: null,
  typedAddress: null,
  hasPanels: null,
  panelCount: null,
  approval: noApproval,
  habits: noHabits,
  habitsConfirmed: false,
})

export type DraftAction =
  | { type: 'bill'; bill: BillReading }
  | { type: 'type-address'; text: string | null }
  | {
      type: 'address'
      address: string
      found?: { placeId: string; center: Position }
    }
  | { type: 'keep-address' }
  | { type: 'panels'; hasPanels: NonNullable<Draft['hasPanels']> }
  | { type: 'roof'; center: Position }
  | { type: 'count'; count: number }
  | { type: 'approval'; answers: Partial<Approval> }
  | { type: 'habits'; habits: Partial<Habits> }
  | { type: 'confirm-habits' }
  | { type: 'saved'; homeId: string; at: string; home: SavedHome }
  | { type: 'open'; home: SavedHome; bill?: BillReading }
  | { type: 'reset' }

/** Turns a saved home back into a draft, showing one of its bills. */
function openHome(home: SavedHome, bill = home.bills.at(-1) ?? null): Draft {
  const { id, revision, address, placeId, answers } = home
  // Panels added since the last bill still need to be counted.
  const added =
    bill?.solar && (answers.hasPanels === 'no' || answers.panelCount === 0)
  const draft: Draft = {
    ...emptyDraft(),
    homeId: id,
    bill,
    address,
    placeId: placeId ?? null,
    ...answers,
    ...(added && { hasPanels: 'yes', panelCount: null }),
    habitsConfirmed: true,
  }
  return {
    ...draft,
    saved: { revision, at: added ? 'changed' : draft.savedAt },
  }
}

/** Applies one answer and clears only the answers that depended on the old one. */
export function reduceDraft(draft: Draft, action: DraftAction): Draft {
  const next = { ...draft, savedAt: new Date().toISOString() }
  switch (action.type) {
    case 'reset':
      return emptyDraft()
    case 'open':
      return openHome(action.home, action.bill)
    case 'saved':
      // Another home can be open by the time this one is saved.
      return draft.homeId === action.homeId
        ? {
            ...draft,
            homeId: action.home.id,
            saved: { revision: action.home.revision, at: action.at },
          }
        : draft
    case 'bill':
      return {
        ...emptyDraft(),
        bill: action.bill,
        hasPanels: action.bill.solar ? 'yes' : null,
      }
    case 'type-address':
      return { ...next, typedAddress: action.text }
    case 'address': {
      const moved =
        draft.address !== null && !samePlace(draft.address, action.address)
      return {
        ...next,
        address: action.address.trim(),
        placeId: action.found?.placeId ?? null,
        center: action.found?.center ?? null,
        locatedAt: action.found ? next.savedAt : null,
        panelEstimate: moved ? undefined : draft.panelEstimate,
        panelCount: moved ? null : draft.panelCount,
      }
    }
    case 'keep-address':
      return next
    case 'panels':
      return action.hasPanels === 'no'
        ? {
            ...next,
            hasPanels: 'no',
            panelEstimate: undefined,
            panelCount: null,
            approval: noApproval,
          }
        : { ...next, hasPanels: action.hasPanels }
    case 'roof':
      return {
        ...next,
        center: action.center,
        panelEstimate: undefined,
        locatedAt: draft.locatedAt ?? next.savedAt,
        panelCount: null,
      }
    case 'count':
      return { ...next, panelEstimate: undefined, panelCount: action.count }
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
