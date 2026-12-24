import type { Collection, Db } from 'mongodb'
import { z } from 'zod'
import { unavailable } from '../../shared/contracts/error.ts'
import {
  production,
  type Production,
  type ProductionRequest,
  type RoofPlane,
} from '../../shared/contracts/production.ts'
import { AppError } from '../errors.ts'

const lifetime = 30 * 24 * 60 * 60 * 1000
/** PVWatts models a year of 365 days, even when the weather data is older. */
const monthDays = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

const answer = z.object({
  errors: z.array(z.string()).max(0),
  outputs: z.object({
    ac_monthly: z.array(z.number().nonnegative()).length(12),
    /** Watts for every hour of the year, in the station's standard time. */
    ac: z.array(z.number().nonnegative()).length(8760),
  }),
  station_info: z.object({ tz: z.literal(-8) }),
})

/** Averages a year of hours into one day for each month, in kWh. */
export function readProduction(payload: unknown): Production {
  const { outputs } = answer.parse(payload)
  let start = 0
  const typicalDays = monthDays.map((days) => {
    const day = Array.from({ length: 24 }, (_, hour) => {
      let watts = 0
      for (let date = 0; date < days; date++)
        watts += outputs.ac[start + date * 24 + hour]!
      return watts / days / 1000
    })
    start += days * 24
    return day
  })
  return production.parse({ monthly: outputs.ac_monthly, typicalDays })
}

type Side = Omit<ProductionRequest, 'planes'> & Omit<RoofPlane, 'share'>

/**
 * Rounds a request so that nearby homes share an answer. A hundredth of a
 * degree is under 1.2 km, and PVWatts uses weather for about 4 km squares.
 */
export const roundRequest = ({ center, kilowatts, tilt, direction }: Side) => ({
  latitude: center.latitude.toFixed(2),
  longitude: center.longitude.toFixed(2),
  kilowatts: Math.max(0.1, kilowatts).toFixed(1),
  tilt: String(Math.round(tilt)),
  direction: String(Math.round(direction) % 360),
})

type Saved = { _id: string; production: Production; expiresAt: Date }

type Options = {
  key: string | undefined
  /** Production needs its own key. The shared demo key is for development. */
  production: boolean
  db: Db
  reserve: () => Promise<void>
}

/** Estimates solar production with PVWatts V8 and remembers each answer. */
export class PvwattsClient {
  #key: string
  #reserve: Options['reserve']
  #saved: Collection<Saved>

  constructor({ key, production, db, reserve }: Options) {
    if (production && !key)
      throw Error('Set PVWATTS_API_KEY before starting production.')
    this.#key = key || 'DEMO_KEY'
    this.#reserve = reserve
    this.#saved = db.collection<Saved>('production_estimates')
  }

  async prepare() {
    await this.#saved.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
  }

  /** Adds up what each side of the roof makes with its share of the panels. */
  async estimate({
    planes,
    ...request
  }: ProductionRequest): Promise<Production> {
    const sides = await Promise.all(
      planes.map(async ({ share, ...plane }) => ({
        share,
        made: await this.#side({ ...request, ...plane }),
      })),
    )
    const total = (of: (made: Production) => number) =>
      sides.reduce((sum, { share, made }) => sum + share * of(made), 0)
    return production.parse({
      monthly: monthDays.map((_, i) => total(({ monthly }) => monthly[i]!)),
      typicalDays: monthDays.map((_, i) =>
        Array.from({ length: 24 }, (_, hour) =>
          total(({ typicalDays }) => typicalDays[i]![hour]!),
        ),
      ),
    })
  }

  /** What all the panels would make on one side of the roof. */
  async #side(request: Side): Promise<Production> {
    const rounded = roundRequest(request)
    const id = Object.values(rounded).join(',')
    const saved = await this.#saved.findOne({ _id: id })
    if (saved && saved.expiresAt.getTime() > Date.now())
      return production.parse(saved.production)
    const result = await this.#ask(rounded)
    await this.#saved.updateOne(
      { _id: id },
      {
        $set: {
          production: result,
          expiresAt: new Date(Date.now() + lifetime),
        },
      },
      { upsert: true },
    )
    return result
  }

  async #ask(request: ReturnType<typeof roundRequest>) {
    await this.#reserve()
    try {
      const query = new URLSearchParams({
        lat: request.latitude,
        lon: request.longitude,
        system_capacity: request.kilowatts,
        tilt: request.tilt,
        azimuth: request.direction,
        // Standard panels, fixed to a roof, with the default losses.
        module_type: '0',
        array_type: '1',
        losses: '14',
        timeframe: 'hourly',
      })
      const response = await fetch(
        'https://developer.nlr.gov/api/pvwatts/v8.json?' + query,
        {
          headers: { 'X-Api-Key': this.#key },
          signal: AbortSignal.timeout(15000),
        },
      )
      if (!response.ok) throw Error(`PVWatts answered ${response.status}`)
      return readProduction(await response.json())
    } catch (cause) {
      throw new AppError('service_unavailable', {
        message: unavailable.production,
        cause,
      })
    }
  }
}
