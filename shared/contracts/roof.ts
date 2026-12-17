import { z } from 'zod'
import { positionSchema } from './home.ts'
import { roofPlanes } from './production.ts'

export const roofPath = '/api/roof'
export const roofRequest = z.strictObject({ center: positionSchema })

/** A closed outline on the map. */
export const roofRing = z.array(positionSchema).min(4).max(1000)

/** Missing when Google has no model of the roof. */
const planes = roofPlanes.optional()

export const roofResult = z.discriminatedUnion('status', [
  z.strictObject({
    status: z.literal('found'),
    /** Each panel area: its outline first, then any holes in it. */
    areas: z.array(z.array(roofRing).min(1).max(20)).min(1).max(100),
    squareMeters: z.number().positive(),
    /** An estimate from the area. The person always confirms it. */
    estimatedCount: z.int().positive(),
    /** How many panels Google thinks the whole roof could hold. */
    roofCapacity: z.int().nonnegative().optional(),
    capturedOn: z.iso.date().optional(),
    /** The sides of the roof that hold the panels. */
    planes,
  }),
  z.strictObject({
    status: z.literal('none-found'),
    /** The sides where Google would put a usual number of panels. */
    planes,
    roofCapacity: z.int().nonnegative().optional(),
    capturedOn: z.iso.date().optional(),
  }),
  /** Google answered about a building that doesn't contain the point. */
  z.strictObject({ status: z.literal('wrong-building') }),
  /** The roof's shape can be known even when nobody looked for panels. */
  z.strictObject({ status: z.literal('no-coverage'), planes }),
])
export type RoofResult = z.infer<typeof roofResult>
