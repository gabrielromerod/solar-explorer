import { z } from 'zod'

export const billPhotoPath = '/api/bills/photo'

export const solarVersion = z.enum(['nem1', 'nem2', 'solar-billing'])
export type SolarVersion = z.infer<typeof solarVersion>

export const planId = z.enum(['TOU-D-4-9PM', 'TOU-D-5-8PM', 'TOU-D-PRIME', 'D'])
export type PlanId = z.infer<typeof planId>

export const season = z.enum(['summer', 'winter'])
export type Season = z.infer<typeof season>

/** The price periods SCE prints, including the two steps of the tiered plan. */
export const ratePeriod = z.enum([
  'on-peak',
  'mid-peak',
  'off-peak',
  'super-off-peak',
  'tier-1',
  'tier-2',
])
export type RatePeriod = z.infer<typeof ratePeriod>

const kwh = z.number().min(0).max(100000)
const netKwh = z.number().min(-100000).max(100000)
const dollars = z.number().min(-100000).max(100000)
/** Dollars per kWh. */
const price = z.number().min(-5).max(5)
export const month = z.string().regex(/^\d{4}-(0[1-9]|1[012])$/)
export const zip = z.string().regex(/^\d{5}$/)

export const billPeriod = z.strictObject({
  season,
  period: ratePeriod,
  /** Bought from SCE. Known only when the bill separates it from exports. */
  imports: kwh.optional(),
  exports: kwh.optional(),
  /** Bought minus sent. Older solar bills print only this for each period. */
  net: netKwh.optional(),
  delivery: price.optional(),
  generation: price.optional(),
  /** Credits printed for a net-export period, in dollars, before adjustments. */
  netCredits: z
    .strictObject({
      delivery: dollars.nonnegative(),
      generation: dollars.nonnegative(),
    })
    .optional(),
})
export type BillPeriod = z.infer<typeof billPeriod>

/** Money on the bill that isn't for this month's electricity. */
export const otherAmount = z.strictObject({
  kind: z.enum(['settlement', 'adjustment', 'past-balance']),
  /** Missing when the bill names it but the amount can't be read. */
  amount: dollars.optional(),
})

/** ISO dates are UTC midnights. SCE includes both days on the bill. */
export const daysIn = ({
  startsOn,
  endsOn,
}: {
  startsOn: string
  endsOn: string
}) => (Date.parse(endsOn) - Date.parse(startsOn)) / 86_400_000 + 1

/**
 * What one SCE bill says. Only the issuer and the dates are always there. A
 * value that can't be read, or doesn't add up, is left out and never guessed.
 */
export const billReading = z
  .strictObject({
    issuer: z.literal('SCE'),
    startsOn: z.iso.date(),
    endsOn: z.iso.date(),
    dueOn: z.iso.date().optional(),
    address: z.string().trim().min(5).max(200).optional(),
    zip: zip.optional(),
    /** Missing for plans the app doesn't know. It then uses printed prices. */
    plan: planId.optional(),
    /** Bills with a CARE or FERA discount. */
    discounted: z.boolean(),
    /** The community power provider, when SCE only delivers the electricity. */
    community: z.string().trim().min(1).max(80).optional(),

    imports: kwh.optional(),
    exports: kwh.optional(),
    net: netKwh.optional(),
    periods: z.array(billPeriod).max(24),

    amountDue: dollars.optional(),
    /** Electricity charges for this month, after credits for exports. */
    monthCost: dollars.optional(),
    otherAmounts: z.array(otherAmount).max(10),
    /** Dollars a day, whatever the use. */
    dailyCharge: z.number().min(0).max(20).optional(),
    baselineCredit: price.optional(),
    /** Per-kWh charges that are the same in every period. */
    surcharge: price.optional(),
    /** Per-kWh charges that NEM 2 credits can't cover. */
    nonbypassable: price.optional(),
    /** What the Solar Billing Plan paid for each kWh sent this month. */
    exportCredit: price.optional(),

    solar: z.boolean(),
    program: solarVersion.optional(),
    yearToDateNet: netKwh.optional(),
    /** Average kWh a day, this year and one year earlier. */
    dailyUse: z.strictObject({ thisYear: netKwh, lastYear: netKwh }).optional(),
    history: z.array(z.strictObject({ month, net: netKwh })).max(36),
  })
  .refine(
    (bill) => {
      const days = daysIn(bill)
      return days > 0 && days <= 100
    },
    { path: ['endsOn'], message: 'A billing period lasts 1 to 100 days.' },
  )
export type BillReading = z.infer<typeof billReading>

/** The month a bill belongs to: the one its billing period ends in. */
export const billMonth = ({ endsOn }: Pick<BillReading, 'endsOn'>) =>
  endsOn.slice(0, 7)

/** Photos of one bill, or the pages of a scanned PDF, as JPEG images. */
export const photoReadRequest = z.strictObject({
  images: z
    .array(
      z
        .base64()
        .min(4)
        .max(2666668)
        .refine((image) => image.startsWith('/9j/'), 'Send JPEG images.'),
    )
    .min(1)
    .max(10),
})
export const photoReadResponse = billReading
