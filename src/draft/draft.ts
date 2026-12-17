import { sampleRoof, type SampleHome } from '../../shared/contracts/sample.ts'
import { z } from 'zod'
import {
  homeAnswers,
  homeLocation,
  type Approval,
  type Habits,
  type HomeAnswers,
  type PanelEstimate,
  type Position,
  type SavedHome,
} from '../../shared/contracts/home.ts'
import {
  roofPlanes,
  type RoofPlane,
} from '../../shared/contracts/production.ts'
import { billReading, type BillReading } from '../../shared/contracts/bill.ts'
import {
  hasPanels,
  noApproval,
  noHabits,
  programFor,
} from '../../shared/insights/nem.ts'
import type { Quotes } from '../../shared/insights/upgrades.ts'
import { samePlace } from '../homes/samePlace.ts'

const amount = z.number().min(0).max(1_000_000).nullable().optional()
const quotesSchema = z.strictObject({
  panels: amount,
  battery: amount,
  loanRate: z.number().min(0).max(1).nullable().optional(),
  leases: z
    .strictObject({ panels: amount, battery: amount, both: amount })
    .optional(),
}) satisfies z.ZodType<Quotes>

/** What a person has told us so far. It never holds the bill file itself. */
export const draftSchema = z.strictObject({
  version: z.literal(3),
  // null means the visitor chose their own roof while using the example bill.
  sample: z.strictObject({ roof: sampleRoof.nullable() }).optional(),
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
  /**
   * The roof's shape, or null planes when Google has none. Google lets apps
   * keep it for 30 days, so it stays in this browser and never on an account.
   */
  roof: z
    .strictObject({ planes: roofPlanes.nullable(), readAt: z.iso.datetime() })
    .nullable()
    .default(null),
  /** A different address being typed, or null to use the one on the bill. */
  typedAddress: z.string().max(200).nullable(),
  ...homeAnswers.shape,
  habitsConfirmed: z.boolean(),
  /** Prices from the person's own quotes. They stay in this browser. */
  quotes: quotesSchema.default({}),
})
export type Draft = z.infer<typeof draftSchema>
export type { Habits }

export const emptyDraft = (): Draft => ({
  version: 3,
  savedAt: new Date().toISOString(),
  homeId: crypto.randomUUID(),
  saved: null,
  bill: null,
  address: null,
  placeId: null,
  center: null,
  locatedAt: null,
  roof: null,
  typedAddress: null,
  hasPanels: null,
  panelEstimate: null,
  approval: noApproval,
  habits: noHabits,
  habitsConfirmed: false,
  quotes: {},
})

export type DraftAction =
  | { type: 'sample'; home: SampleHome }
  | { type: 'own-roof' }
  | { type: 'exit-sample'; previous: Draft | null }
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
  | { type: 'planes'; planes: RoofPlane[] | null }
  | { type: 'count'; panels: PanelEstimate }
  | { type: 'approval'; answers: Partial<Approval> }
  | { type: 'habits'; habits: Partial<Habits> }
  | { type: 'confirm-habits' }
  | { type: 'quotes'; quotes: Quotes }
  | { type: 'saved'; homeId: string; at: string; home: SavedHome }
  | { type: 'open'; home: SavedHome; bill?: BillReading }
  | { type: 'reset' }

/** Turns a saved home back into a draft, showing one of its bills. */
function openHome(home: SavedHome, bill = home.bills.at(-1) ?? null): Draft {
  const { id, revision, address, placeId, answers } = home
  // Panels added since the last bill still need to be counted.
  const added =
    bill?.solar &&
    (answers.hasPanels === 'no' || answers.panelEstimate?.count === 0)
  const draft: Draft = {
    ...emptyDraft(),
    homeId: id,
    bill,
    address,
    placeId: placeId ?? null,
    ...answers,
    ...(added && { hasPanels: 'yes', panelEstimate: null }),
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
      return {
        ...openHome(action.home, action.bill),
        ...(draft.homeId === action.home.id && {
          quotes: draft.quotes,
          roof: draft.roof,
        }),
      }
    case 'saved':
      // Another home can be open by the time this one is saved.
      return draft.homeId === action.homeId
        ? {
            ...draft,
            homeId: action.home.id,
            saved: { revision: action.home.revision, at: action.at },
          }
        : draft
    case 'sample':
      return {
        ...emptyDraft(),
        sample: { roof: action.home.roof },
        bill: action.home.bill,
        address: action.home.bill.address ?? null,
        hasPanels: 'yes',
      }
    case 'exit-sample':
      return action.previous ?? emptyDraft()
    case 'own-roof':
      if (!draft.sample || !draft.bill) return draft
      return {
        ...emptyDraft(),
        sample: { roof: null },
        bill: { ...draft.bill, address: undefined, zip: undefined },
        hasPanels: 'yes',
        habits: draft.habits,
      }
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
        roof: null,
        panelEstimate: moved ? null : draft.panelEstimate,
      }
    }
    case 'keep-address':
      return next
    case 'panels':
      return action.hasPanels === 'no'
        ? {
            ...next,
            hasPanels: 'no',
            panelEstimate: null,
            approval: noApproval,
          }
        : { ...next, hasPanels: action.hasPanels }
    case 'roof':
      return {
        ...next,
        center: action.center,
        locatedAt: draft.locatedAt ?? next.savedAt,
        roof: null,
        panelEstimate: null,
      }
    case 'planes':
      // Nothing the person said, so there is nothing new to save.
      return draft.roof
        ? draft
        : { ...draft, roof: { planes: action.planes, readAt: next.savedAt } }
    case 'count':
      return { ...next, panelEstimate: action.panels }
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
    case 'quotes':
      // Quotes aren't saved to the account, so the home hasn't changed.
      return { ...draft, quotes: { ...draft.quotes, ...action.quotes } }
    case 'confirm-habits':
      return { ...next, habitsConfirmed: true }
  }
}

export const hasSolar = (draft: Draft) => hasPanels(draft)

export const answersOf = (draft: Draft): HomeAnswers => ({
  hasPanels: draft.hasPanels,
  panelEstimate: draft.panelEstimate,
  approval: draft.approval,
  habits: draft.habits,
})

export const programOf = (draft: Draft) =>
  programFor(draft.bill, answersOf(draft))
