import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { Db } from 'mongodb'
import { z } from 'zod'
import { planOf } from '../shared/bill/parseBill.ts'
import {
  billMonth,
  billReading,
  type BillReading,
} from '../shared/contracts/bill.ts'
import { confirmedCount, savedHome } from '../shared/contracts/home.ts'
import { noApproval, noHabits } from '../shared/insights/nem.ts'
import type { HomeRow } from './homes.ts'

// Moves homes saved by the first version of the app. Only the parts that are
// still used are described here, so old profiles with other data still load.
const oldBill = z.object({
  provider: z.string().catch(''),
  period: z.string().catch(''),
  due: z.string().catch(''),
  rate: z.string().catch(''),
  address: z.string().catch(''),
  zip: z.string().catch(''),
  kwh: z.number().optional().catch(undefined),
  exports: z.number().optional().catch(undefined),
  net: z.number().optional().catch(undefined),
  cost: z.number().optional().catch(undefined),
  nemCharges: z.unknown().optional(),
})
const oldHousehold = z.object({
  home: z.object({
    address: z.string(),
    panelCount: z.int().optional().catch(undefined),
  }),
  report: z
    .object({ bills: z.array(oldBill) })
    .optional()
    .catch(undefined),
})
const oldProfile = z.object({
  _id: z.string(),
  data: z.object({
    households: z.array(z.unknown()).optional(),
    home: z.unknown().optional(),
    report: z.unknown().optional(),
  }),
})

const isoDate = (text?: string) => {
  const [month, day, year] = text?.split('/') ?? []
  return month && day && year
    ? `${year.padStart(4, '20')}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
    : undefined
}

/** Keeps totals only. The first reader could mix up prices. */
function convertBill(old: z.infer<typeof oldBill>): BillReading | undefined {
  if (!/southern california edison|\bSCE\b/i.test(old.provider)) return
  const dates = old.period.match(/\d+\/\d+\/\d+/g)
  return billReading.safeParse({
    issuer: 'SCE',
    startsOn: isoDate(dates?.[0]),
    endsOn: isoDate(dates?.[1]),
    dueOn: isoDate(old.due),
    address: old.address || undefined,
    zip: old.zip || undefined,
    plan: planOf(old.rate),
    discounted: /-(CARE|FERA)\b/i.test(old.rate),
    imports: old.kwh,
    exports: old.exports,
    net: old.exports ? old.net : undefined,
    amountDue: old.cost,
    periods: [],
    otherAmounts: [],
    history: [],
    solar: Boolean(old.exports || old.nemCharges),
    program: old.nemCharges ? 'nem2' : undefined,
  }).data
}

/** The same home always gets the same ID, so a second run finds it. */
function idFor(owner: string, address: string) {
  const hex = createHash('sha256')
    .update(owner + '\n' + address.toLowerCase())
    .digest('hex')
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    '8' + hex.slice(13, 16),
    '8' + hex.slice(17, 20),
    hex.slice(20, 32),
  ].join('-')
}

function convertHome(owner: string, input: unknown): HomeRow | undefined {
  const household = oldHousehold.safeParse(input)
  if (!household.success) return
  const { home, report } = household.data
  const byMonth = new Map<string, BillReading>()
  for (const old of report?.bills ?? []) {
    const bill = convertBill(old)
    if (bill) byMonth.set(billMonth(bill), bill)
  }
  const bills = [...byMonth.values()].sort((a, b) =>
    a.endsOn.localeCompare(b.endsOn),
  )
  const panelCount =
    home.panelCount !== undefined && home.panelCount <= 200
      ? home.panelCount
      : null
  // The old app's own estimates came from sources this app no longer uses.
  const solar = Boolean(panelCount) || bills.some((bill) => bill.solar)
  const row = {
    _id: idFor(owner, home.address),
    owner,
    revision: 1,
    address: home.address,
    answers: {
      hasPanels: solar ? ('yes' as const) : null,
      panelEstimate: panelCount === null ? null : confirmedCount(panelCount),
      approval: noApproval,
      habits: noHabits,
    },
    bills,
  }
  const { _id: id, owner: _owner, ...rest } = row
  return savedHome.safeParse({ id, ...rest }).success ? row : undefined
}

/** Copies every old profile. Homes that were already moved are left alone. */
export async function moveProfiles(db: Db) {
  const homes = db.collection<HomeRow>('homes')
  const result = { moved: 0, alreadyMoved: 0, skipped: 0 }
  for await (const row of db.collection('solar_profiles').find()) {
    const profile = oldProfile.safeParse(row)
    if (!profile.success) {
      result.skipped++
      continue
    }
    const { _id: owner, data } = profile.data
    const households = data.households?.length
      ? data.households
      : data.home
        ? [{ home: data.home, report: data.report }]
        : []
    for (const household of households) {
      const home = convertHome(owner, household)
      if (!home) {
        result.skipped++
        continue
      }
      const { _id, ...fields } = home
      const { upsertedCount } = await homes.updateOne(
        { _id },
        { $setOnInsert: fields },
        { upsert: true, writeConcern: { w: 'majority' } },
      )
      if (upsertedCount) result.moved++
      else result.alreadyMoved++
    }
  }
  return result
}

/** Saves the old roof photos to a private file, then removes them. */
export async function retireRoofPhotos(db: Db, folder: string) {
  const reviews = await db.collection('roof_reviews').find().toArray()
  if (!reviews.length) return undefined
  await mkdir(folder, { recursive: true, mode: 0o700 })
  const name = new Date().toISOString().replaceAll(':', '-')
  const file = resolve(folder, `${db.databaseName}-roof_reviews-${name}.json`)
  await writeFile(file, JSON.stringify(reviews), { mode: 0o600, flag: 'wx' })
  await db.collection('roof_reviews').drop()
  return { file, count: reviews.length }
}
