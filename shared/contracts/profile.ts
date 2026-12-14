import { z } from 'zod'
import { homeSchema } from './bill.ts'
import {
  fullAddress,
  locationRequest,
  positionSchema,
  solarRequest,
  solarResponse,
} from './solar.ts'

export const profilePath = '/api/account/profile'
export const modePath = '/api/account/mode'
export const testPath = '/api/account/test'
export const accountMode = z.strictObject({ local: z.boolean() })
export const localLink = z.strictObject({ url: z.url() })
export const confirmedHome = z
  .strictObject({
    address: fullAddress,
    zip: locationRequest.shape.zip,
    center: positionSchema.optional(),
  })
  .refine(
    ({ address, zip }) => address.match(/(\d{5})(?:-\d{4})?$/)?.[1] === zip,
  )
export type ConfirmedHome = z.infer<typeof confirmedHome>
export const routineSchema = z.strictObject({
  device: z.string().trim().min(1).max(80),
  hours: z.number().positive().max(24),
  timing: z.string().trim().min(1).max(32),
})
export const chargingRates = z.strictObject({
  label: z.enum(['Winter', 'Summer weekday', 'Summer weekend']).optional(),
  day: z.number().nonnegative().optional(),
  peak: z.number().nonnegative(),
  regular: z.number().nonnegative(),
})
export type ChargingRates = z.infer<typeof chargingRates>
const chargingPlan = z
  .strictObject({
    make: z.string().min(1).max(80),
    model: z.string().max(100),
    year: z.int().min(1900).max(2200),
    version: z.string().max(100),
    batteryOverride: z
      .string()
      .max(20)
      .refine((v) => Number(v) > 0 && Number(v) <= 300)
      .nullable(),
    rates: chargingRates.optional(),
    level: z.enum(['Level 1', 'Level 2']),
    weekly: z.int().min(1).max(7).optional(),
    monthly: z.int().min(1).max(4).optional(),
    start: z.int().min(0).max(23),
    from: z.int().min(0).max(99),
    to: z.int().min(1).max(100),
    efficiency: z.int().min(60).max(100),
  })
  .refine(
    (p) =>
      p.from < p.to && (p.weekly === undefined) !== (p.monthly === undefined),
  )
export type ChargingPlan = z.infer<typeof chargingPlan>
export const savedReport = z.strictObject({
  bills: z
    .array(homeSchema)
    .min(1)
    .max(120)
    .refine((bills) =>
      bills.every((b, i) => !i || b.month > bills[i - 1]!.month),
    ),
  routine: routineSchema.optional(),
})
export const savedSolar = z
  .strictObject({
    home: confirmedHome,
    request: solarRequest,
    production: solarResponse,
    array: z
      .strictObject({
        panels: z.int().positive(),
        watts: z.int().positive(),
        planned: z.boolean(),
      })
      .optional(),
  })
  .refine(
    ({ home, request, array }) =>
      home.zip === request.zip &&
      (!array || (array.panels * array.watts) / 1000 === request.capacity),
  )
export type SavedSolar = z.infer<typeof savedSolar>
export const preferences = z.strictObject({
  name: z.string().trim().max(60),
  home: confirmedHome.optional(),
  report: savedReport.optional(),
  solar: savedSolar.optional(),
  ev: chargingPlan.optional(),
})
export const profileUpdate = z.strictObject({
  owner: z.string().min(1),
  revision: z.int().nonnegative(),
  data: preferences,
})
export const profileSchema = profileUpdate.extend({
  email: z.email(),
  local: z.boolean(),
})
export const profileFailure = z.strictObject({
  code: z.enum(['invalid', 'expired', 'conflict', 'unavailable']),
})
export type Profile = z.infer<typeof profileSchema>
export type Preferences = z.infer<typeof preferences>
