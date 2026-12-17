import { z } from 'zod'
import { homeAnswers } from './home.ts'
import { production, roofPlanes } from './production.ts'
import { billReading } from './bill.ts'

export const analysisPath = '/api/analysis'

/** The rules in section 6.2 of the plan. */
export const insightId = z.enum([
  'W1',
  'W2',
  'W3',
  'W4',
  'W5',
  'N1',
  'N2',
  'N3',
  'N4',
  'A1',
  'A2',
  'L1',
  'L2',
  'L3',
  'E1',
  'E2',
  'E3',
  'E4',
  'S1',
  'S2',
  'B1',
  'U1',
  'U2',
  'U3',
  'R1',
  'R2',
  'R3',
])

export const sourceSchema = z.strictObject({
  label: z.string().min(1),
  url: z.url({ protocol: /^https$/ }),
  /** When the value took effect, and when we last checked it. */
  effectiveDate: z.iso.date().optional(),
  checkedDate: z.iso.date(),
})
export type Source = z.infer<typeof sourceSchema>

/** What a number assumes. The app shows each one beside the result. */
export const note = z.enum([
  'nem2-assumed',
  'usual-miles',
  'night-charging-assumed',
  'sce-prices',
  'before-discount',
  'one-season',
  'year-unknown',
  'panels-estimated',
  'example-size',
  'roof-assumed',
  'roof-measured',
])
export type Note = z.infer<typeof note>

export const insight = z.strictObject({
  id: insightId,
  /** Named numbers for the rule's sentence, unrounded. */
  values: z.record(z.string(), z.number()),
  range: z
    .strictObject({ low: z.number(), high: z.number() })
    .refine(({ low, high }) => low <= high)
    .optional(),
  /** Words for the sentence, such as a month or a season. */
  labels: z.record(z.string(), z.string()).optional(),
  notes: z.array(note).optional(),
  estimated: z.boolean(),
  sources: z.array(sourceSchema),
})
export type Insight = z.infer<typeof insight>

/** Answers are missing while the person is still on the first steps. */
export const analysisRequest = z.strictObject({
  bill: billReading,
  earlierBills: z.array(billReading).max(119),
  answers: homeAnswers.optional(),
  /** What 1 kW of panels on this roof makes. */
  production: production.optional(),
  /** The roof it was estimated for. Missing when we assumed one. */
  planes: roofPlanes.optional(),
})
export type AnalysisRequest = z.infer<typeof analysisRequest>
export const analysis = z.strictObject({ insights: z.array(insight) })
export type Analysis = z.infer<typeof analysis>
