import { z } from 'zod'
import { positionSchema } from './home.ts'

export const productionPath = '/api/production'

export const productionRequest = z.strictObject({
  center: positionSchema,
  kilowatts: z.number().min(0.05).max(100),
  /** Degrees from flat. */
  tilt: z.number().min(0).max(90),
  /** Degrees clockwise from north. South is 180. */
  direction: z.number().min(0).lt(360),
})
export type ProductionRequest = z.infer<typeof productionRequest>

/** Solar made in a typical weather year, in kWh. January comes first. */
export const production = z.strictObject({
  monthly: z.array(z.number().nonnegative()).length(12),
  /** An average day of each month, by hour in Pacific Standard Time. */
  typicalDays: z.array(z.array(z.number().nonnegative()).length(24)).length(12),
})
export type Production = z.infer<typeof production>
