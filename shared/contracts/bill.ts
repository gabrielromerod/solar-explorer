import { z } from 'zod'
export const billRanges = [
  'Under $100',
  '$100–$199',
  '$200–$299',
  '$300 or more',
] as const
const nemSeason = z.object({
  baseline: z.number().nonnegative(),
  netFees: z.number().nonnegative(),
  importFees: z.number().nonnegative(),
})
export const homeSchema = z.object({
  address: z.string().trim(),
  zip: z.string().regex(/^\d{5}$/),
  provider: z.string().trim(),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[012])$/),
  rate: z.string().trim(),
  kwh: z.number().nonnegative(),
  cost: z.number(),
  exports: z.number().nonnegative().optional(),
  peak: z.number().nonnegative().optional(),
  peakWindow: z.string(),
  net: z.number().optional(),
  generation: z.number().nonnegative().optional(),
  period: z.string(),
  due: z.string(),
  peakPrice: z.number().nonnegative().optional(),
  offPrice: z.number().nonnegative().optional(),
  energyRates: z
    .array(
      z.object({
        season: z.string(),
        period: z.string(),
        delivery: z.number(),
        generation: z.number(),
      }),
    )
    .optional(),
  periods: z
    .array(
      z.object({
        label: z.string(),
        imports: z.number().nonnegative(),
        exports: z.number().nonnegative(),
      }),
    )
    .optional(),
  history: z.array(z.object({ month: z.string(), kwh: z.number() })),
})
export type Home = z.infer<typeof homeSchema>

export const extractPath = '/api/bill/extract'
export const documentRequest = z.union([
  z.object({ pdf: z.base64().min(4).max(1333336) }),
  z.object({ images: z.array(z.base64().min(4).max(2666668)).min(1).max(10) }),
])
export const billDraft = homeSchema.partial()
