import { z } from 'zod'
import { billMonth, billReading, month, solarVersion } from './bill.ts'

export const addressPath = '/api/address'
export const homesPath = '/api/homes'
export const homePath = homesPath + '/:id'
export const homeBillPath = homePath + '/bills/:month'

export const positionSchema = z.strictObject({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
})
export type Position = z.infer<typeof positionSchema>

export const addressRequest = z.strictObject({
  address: z.string().trim().min(5).max(200),
})

/** The rectangle around SCE's area, for address suggestions. */
export const sceBounds = {
  west: -120.294,
  south: 33.163,
  east: -114.131,
  north: 38.491,
} as const

/** A building Google found for an address. */
export const homeLocation = z.strictObject({
  address: z.string().trim().min(5).max(200),
  placeId: z.string().min(1).max(500),
  center: positionSchema,
})
export type HomeLocation = z.infer<typeof homeLocation>

/** Utility outlines are approximate, so this can only be a warning. */
export const addressResult = homeLocation.extend({ inSceArea: z.boolean() })

export const era = z.enum(['before-2017', '2017-2023', 'after-2023'])

/** What a person remembers about when SCE approved their solar. */
export const approvalSchema = z.strictObject({
  approved: z.enum([...era.options, 'unsure']).nullable(),
  appliedInTime: z.boolean().nullable(),
  movedInFirst: z.boolean().nullable(),
  livedHereSince: era.nullable(),
})
export type Approval = z.infer<typeof approvalSchema>

export const habitsSchema = z.strictObject({
  airConditioning: z.boolean(),
  dryerLoads: z.int().min(0).max(30),
  dishwasherRuns: z.int().min(0).max(30),
  ev: z.enum(['yes', 'planning', 'no']).nullable(),
  weeklyMiles: z.number().min(0).max(5000).nullable(),
  charging: z.enum(['day', 'evening', 'night']).nullable(),
  battery: z.boolean().nullable(),
})
export type Habits = z.infer<typeof habitsSchema>

/**
 * How many panels the home has, and how we know. Zero means no panels. Only the
 * person can confirm a count.
 */
export const panelEstimate = z.strictObject({
  count: z.int().min(0).max(200),
  status: z.enum(['estimated', 'confirmed']),
  source: z.enum(['google', 'user']),
})
export type PanelEstimate = z.infer<typeof panelEstimate>
/** Only the browser draft may cache an unconfirmed Google estimate. */
export const isGoogleEstimate = (value: PanelEstimate | null) =>
  value?.source === 'google' && value.status === 'estimated'

export const confirmedCount = (
  count: number,
  source: PanelEstimate['source'] = 'user',
): PanelEstimate => ({ count, status: 'confirmed', source })

/** Everything the person told us about the home. Null means not answered. */
export const homeAnswers = z.strictObject({
  hasPanels: z.enum(['yes', 'no', 'unsure']).nullable(),
  panelEstimate: panelEstimate.nullable(),
  approval: approvalSchema,
  habits: habitsSchema,
})
export type HomeAnswers = z.infer<typeof homeAnswers>

export const solarProgram = z.strictObject({
  version: solarVersion,
  decidedBy: z.enum(['bill', 'answer', 'assumed']),
})
export type SolarProgram = z.infer<typeof solarProgram>

/** Revision 0 creates the home. Any other must match the saved one. */
export const homeUpdate = z.strictObject({
  revision: z.int().min(0),
  address: z.string().trim().min(5).max(200),
  /** Google lets apps keep this, unlike a location. */
  placeId: homeLocation.shape.placeId.optional(),
  answers: homeAnswers.refine(
    ({ panelEstimate }) => !isGoogleEstimate(panelEstimate),
  ),
})
export type HomeUpdate = z.infer<typeof homeUpdate>

export const maxBills = 120
export const maxHomes = 20

export const savedHome = homeUpdate.extend({
  id: z.uuid(),
  revision: z.int().positive(),
  /** Oldest first, one for each month. */
  bills: z
    .array(billReading)
    .max(maxBills)
    .refine(
      (bills) =>
        bills.every(
          (bill, i) => !i || billMonth(bill) > billMonth(bills[i - 1]!),
        ),
      'Keep one bill per month, oldest first.',
    ),
})
export type SavedHome = z.infer<typeof savedHome>
export const homeList = z.array(savedHome).max(maxHomes)
export const homeParams = z.strictObject({ id: z.uuid() })
export const homeBillParams = homeParams.extend({ month })
