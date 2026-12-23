import { z } from 'zod'
import { unavailable } from '../../shared/contracts/error.ts'
import {
  homeLocation,
  positionSchema,
  type HomeLocation,
  type Position,
} from '../../shared/contracts/home.ts'
import {
  roofResult,
  roofRing,
  type RoofResult,
} from '../../shared/contracts/roof.ts'
import { panel } from '../../shared/rates/assumptions.ts'
import { AppError } from '../errors.ts'
import { planesOf, roofModel } from './roofPlanes.ts'

const geocodeAnswer = z.object({
  results: z
    .array(
      z.object({
        placeId: z.string(),
        location: positionSchema,
        granularity: z.string(),
        formattedAddress: z.string(),
        types: z.array(z.string()).default([]),
        /** Missing when Google finds only a street or a city. */
        postalAddress: z
          .object({
            regionCode: z.string(),
            administrativeArea: z.string().optional(),
            locality: z.string().optional(),
          })
          .optional(),
      }),
    )
    .default([]),
})

type Place = z.infer<typeof geocodeAnswer>['results'][number]

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/**
 * Whether Google found the home itself. Its exact matches are on the roof. For
 * the rest it can answer with another city, so the number and city must match.
 * The person then moves the map to the right roof.
 */
function isHome({ granularity, types, ...place }: Place, asked: string) {
  if (granularity === 'ROOFTOP') return true
  const building = ['street_address', 'premise', 'subpremise']
  if (!types.some((type) => building.includes(type))) return false
  const [number, ...rest] = plain(asked).split(' ')
  const city = plain(place.postalAddress?.locality ?? '')
  return (
    /^\d/.test(number!) &&
    plain(place.formattedAddress).split(' ')[0] === number &&
    city !== '' &&
    ` ${rest.join(' ')} `.includes(` ${city} `)
  )
}

const ring = z
  .array(z.tuple([z.number(), z.number()]))
  .transform((points) =>
    points.map(([longitude, latitude]) => ({ latitude, longitude })),
  )
  .pipe(roofRing)
const captureDate = z
  .object({ year: z.int(), month: z.int(), day: z.int() })
  .transform(({ year, month, day }) =>
    [year, month, day].map((part) => String(part).padStart(2, '0')).join('-'),
  )
  .pipe(z.iso.date())
const roofAnswer = z.object({
  boundingBox: z.object({ sw: positionSchema, ne: positionSchema }),
  solarPotential: roofModel
    .extend({ maxArrayPanelsCount: z.int().nonnegative().optional() })
    .optional(),
  detectedArrays: z
    .object({
      detectionStatus: z.string(),
      arrays: z
        .array(
          z.object({
            polygonGeojson: z.object({
              type: z.literal('Polygon'),
              coordinates: z.array(ring),
            }),
          }),
        )
        .optional(),
      latestCaptureDate: captureDate.optional(),
    })
    .optional(),
})

const metersPerDegree = 111320

/** The area inside a closed outline, flat enough for one roof. */
function ringArea(points: Position[]) {
  const squeeze = Math.cos((points[0]!.latitude * Math.PI) / 180)
  let twice = 0
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!]
    // Measured from the first point, because coordinates are large numbers.
    const x = (point: Position) => point.longitude - points[0]!.longitude
    const y = (point: Position) => point.latitude - points[0]!.latitude
    twice += x(a) * y(b) - x(b) * y(a)
  }
  return (Math.abs(twice) / 2) * metersPerDegree ** 2 * squeeze
}

/** Google lists the outline of an area first, then any holes in it. */
const panelArea = ([outline, ...holes]: Position[][]) =>
  ringArea(outline!) - holes.reduce((total, hole) => total + ringArea(hole), 0)

/** Turns Google's answer into one of the four outcomes the app explains. */
export function readRoof(payload: unknown, center: Position): RoofResult {
  const { boundingBox, solarPotential, detectedArrays } =
    roofAnswer.parse(payload)
  const { sw, ne } = boundingBox
  const inside =
    center.latitude >= sw.latitude &&
    center.latitude <= ne.latitude &&
    center.longitude >= sw.longitude &&
    center.longitude <= ne.longitude
  // Google answers with the closest building, which can be another home.
  if (!inside) return { status: 'wrong-building' }
  const common = {
    roofCapacity: solarPotential?.maxArrayPanelsCount,
    capturedOn: detectedArrays?.latestCaptureDate,
  }
  const planes = (areas: Position[][][] = []) =>
    solarPotential &&
    planesOf(
      solarPotential,
      areas.map((area) => ({
        outline: area[0]!,
        squareMeters: panelArea(area),
      })),
    )
  switch (detectedArrays?.detectionStatus) {
    case 'DETECTION_STATUS_ARRAYS_DETECTED': {
      const areas = (detectedArrays.arrays ?? []).map(
        ({ polygonGeojson }) => polygonGeojson.coordinates,
      )
      const squareMeters = areas.reduce(
        (total, area) => total + panelArea(area),
        0,
      )
      return roofResult.parse({
        status: 'found',
        areas,
        squareMeters,
        estimatedCount: Math.max(
          1,
          Math.round(squareMeters / panel.squareMeters),
        ),
        planes: planes(areas),
        ...common,
      })
    }
    case 'DETECTION_STATUS_NO_ARRAYS_DETECTED':
      return { status: 'none-found', planes: planes(), ...common }
    default:
      return { status: 'no-coverage', planes: planes() }
  }
}

/**
 * Google sometimes refuses a request and accepts it a moment later. Each wait
 * doubles from half a second, and up to a fifth more is added at random so
 * that many visitors don't all try again at once. Google's advice:
 * https://developers.google.com/maps/documentation/geocoding/web-service-best-practices#exponential-backoff
 */
export function pause(attempt: number, random: () => number) {
  return Math.round(500 * 2 ** attempt * (1 + random() / 5))
}
const retries = 3
/** Never wait longer than this for one try, whatever Google asks. */
const longestPause = 5000

type Service = 'address' | 'roof'
type Options = {
  key: string | undefined
  /** Counts a request against the whole app's limit, or refuses it. */
  reserve: (service: Service) => Promise<void>
  /** Replaced in tests so they don't wait. */
  sleep?: (milliseconds: number) => Promise<void>
  random?: () => number
}

/** Finds homes and their solar panels with Google Maps Platform. */
export class GoogleClient {
  #options: Options

  constructor(options: Options) {
    this.#options = options
  }

  get available() {
    return Boolean(this.#options.key)
  }

  /** Finds the building at an address, not just its street. */
  async locate(address: string): Promise<HomeLocation> {
    const url = new URL(
      'https://geocode.googleapis.com/v4/geocode/address/' +
        encodeURIComponent(address),
    )
    url.searchParams.set('regionCode', 'US')
    const location = geocodeAnswer
      .transform(({ results }) => {
        const home = results.find(
          (place) =>
            place.postalAddress?.regionCode === 'US' &&
            place.postalAddress.administrativeArea === 'CA' &&
            isHome(place, address),
        )
        if (!home) return undefined
        return {
          address: home.formattedAddress.replace(/, USA$/, ''),
          placeId: home.placeId,
          center: home.location,
        }
      })
      .pipe(homeLocation.optional())
    const home = await this.#get('address', url, location, [
      'results.placeId',
      'results.location',
      'results.granularity',
      'results.formattedAddress',
      'results.types',
      'results.postalAddress',
    ])
    if (!home)
      throw new AppError('not_found', {
        message:
          'We couldn’t find that home. Check the street number and the city.',
      })
    return home
  }

  /** Looks for installed panels, and the shape of the roof, at a point. */
  async findPanels(center: Position): Promise<RoofResult> {
    const url = new URL(
      'https://solar.googleapis.com/v1/buildingInsights:findClosest',
    )
    url.search = new URLSearchParams({
      'location.latitude': String(center.latitude),
      'location.longitude': String(center.longitude),
      additionalInsights: 'DETECTED_ARRAYS',
      requiredQuality: 'BASE',
    }).toString()
    return this.#get(
      'roof',
      url,
      z
        .unknown()
        .transform((payload) =>
          payload === undefined
            ? ({ status: 'no-coverage' } as const)
            : readRoof(payload, center),
        ),
      [
        'boundingBox',
        'solarPotential.maxArrayPanelsCount',
        'solarPotential.roofSegmentStats.pitchDegrees',
        'solarPotential.roofSegmentStats.azimuthDegrees',
        'solarPotential.roofSegmentStats.center',
        'solarPotential.solarPanels.center',
        'solarPotential.solarPanels.segmentIndex',
        'detectedArrays',
      ],
    )
  }

  async #get<T>(
    service: Service,
    url: URL,
    schema: z.ZodType<T>,
    fields: string[],
  ): Promise<T> {
    const send = async () => {
      await this.#options.reserve(service)
      return fetch(url, {
        headers: {
          'X-Goog-Api-Key': this.#options.key ?? '',
          'X-Goog-FieldMask': fields.join(','),
        },
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      })
    }
    try {
      const {
        sleep = (milliseconds: number) =>
          new Promise((resolve) => setTimeout(resolve, milliseconds)),
        random = Math.random,
      } = this.#options
      // Every try goes through reserve, so it counts against the daily limit.
      let response = await send()
      for (let attempt = 0; attempt < retries; attempt++) {
        if (response.status !== 429) break
        const asked = Number(response.headers.get('retry-after')) * 1000 || 0
        await sleep(
          Math.min(longestPause, Math.max(asked, pause(attempt, random))),
        )
        response = await send()
      }
      // Google Solar answers 404 where it has no imagery.
      if (response.status === 404 && service === 'roof')
        return schema.parse(undefined)
      if (!response.ok) throw Error(`Google answered ${response.status}`)
      return schema.parse(await response.json())
    } catch (cause) {
      if (cause instanceof AppError) throw cause
      throw new AppError('service_unavailable', {
        message: unavailable[service],
        cause,
      })
    }
  }
}
