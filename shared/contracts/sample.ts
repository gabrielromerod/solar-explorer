import { z } from 'zod'
import { billReading } from './bill.ts'
import { positionSchema } from './home.ts'
import { production } from './production.ts'

export const samplePath = '/api/sample'
export const sampleRoof = z.strictObject({
  center: positionSchema,
  production,
})
export const sampleHome = z.strictObject({
  bill: billReading,
  roof: sampleRoof,
})
export type SampleHome = z.infer<typeof sampleHome>
