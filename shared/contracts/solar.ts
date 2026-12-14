import { z } from 'zod'
export const locationPath = '/api/solar/location'
export const solarPath = '/api/solar/estimate'
export const locationRequest = z.strictObject({
  zip: z.string().regex(/^\d{5}$/),
})
export const locationResponse = z.strictObject({ place: z.string().min(1) })
export const roofPath = '/api/solar/roof'
export const fullAddress = z
  .string()
  .trim()
  .max(200)
  .regex(/^\d+\S*\s+.*[a-z].*[ ,][a-z]{2,}[ ,]+\d{5}(?:-\d{4})?$/i)
export const roofRequest = z.strictObject({
  address: fullAddress,
})
export const positionSchema = z.strictObject({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
})
export const roofResponse = z.strictObject({
  center: positionSchema,
  zip: locationRequest.shape.zip,
  address: z.string().trim().min(1),
})
export type RoofResponse = z.infer<typeof roofResponse>
export type RoofRequest = z.infer<typeof roofRequest>
export type Position = z.infer<typeof positionSchema>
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
export const solarFailure = z.strictObject({
  code: z.enum(['location', 'settings', 'unavailable']),
})
export type SolarRequest = z.infer<typeof solarRequest>
export type SolarResponse = z.infer<typeof solarResponse>
export type SolarFailure = z.infer<typeof solarFailure>
export type LocationRequest = z.infer<typeof locationRequest>
export type LocationResponse = z.infer<typeof locationResponse>

export const countPath = '/api/solar/count'
export const countRequest = z.strictObject({
  image: z.base64().min(4).max(2666668),
})
export const countResponse = z.strictObject({
  panels: z.number().int().min(0).max(500).nullable(),
})
export type CountRequest = z.infer<typeof countRequest>
export type CountResponse = z.infer<typeof countResponse>
export const suggestPath = '/api/solar/suggest'
export const suggestRequest = z.strictObject({
  query: z.string().trim().min(5).max(200),
})
export const suggestResponse = z.strictObject({
  addresses: z.array(fullAddress).max(5),
})
export type SuggestRequest = z.infer<typeof suggestRequest>
export type SuggestResponse = z.infer<typeof suggestResponse>
