import { z } from 'zod'
import { positionSchema, type Position } from './home.ts'

export { positionSchema, type Position }
export const locationRequest = z.strictObject({
  zip: z.string().regex(/^\d{5}$/),
})
export const fullAddress = z
  .string()
  .trim()
  .max(200)
  .regex(/^\d+\S*\s+.*[a-z].*[ ,][a-z]{2,}[ ,]+\d{5}(?:-\d{4})?$/i)
export const solarRequest = locationRequest.extend({
  position: positionSchema.optional(),
  capacity: z.number().min(0.05).max(500000),
  tilt: z.number().min(0).max(90),
  azimuth: z.number().min(0).lt(360),
})
export const solarResponse = z.strictObject({
  annualProduction: z.number().nonnegative(),
  monthlyProduction: z.array(z.number().nonnegative()).length(12),
})
