import { z } from 'zod'
import { positionSchema } from './home.ts'

export const productionPath = '/api/production'

/** One side of a roof, and how much of the solar system is on it. */
export const roofPlane = z.strictObject({
  /** Degrees from flat. */
  tilt: z.number().min(0).max(90),
  /** Degrees clockwise from north. South is 180. */
  direction: z.number().min(0).lt(360),
  share: z.number().positive().max(1),
})
export type RoofPlane = z.infer<typeof roofPlane>

/** Each side needs its own estimate, so only the largest few count. */
export const maxPlanes = 4
export const roofPlanes = z
  .array(roofPlane)
  .min(1)
  .max(maxPlanes)
  .refine(
    (planes) =>
      Math.abs(planes.reduce((sum, { share }) => sum + share, 0) - 1) < 0.001,
    'The shares add up to 1.',
  )

export const productionRequest = z.strictObject({
  center: positionSchema,
  kilowatts: z.number().min(0.05).max(100),
  planes: roofPlanes,
})
export type ProductionRequest = z.infer<typeof productionRequest>

/** Solar made in a typical weather year, in kWh. January comes first. */
export const production = z.strictObject({
  monthly: z.array(z.number().nonnegative()).length(12),
  /** An average day of each month, by hour in Pacific Standard Time. */
  typicalDays: z.array(z.array(z.number().nonnegative()).length(24)).length(12),
})
export type Production = z.infer<typeof production>
