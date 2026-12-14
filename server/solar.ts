import { Router, type Response } from 'express'
import { z } from 'zod'
import {
  suggestPath,
  suggestRequest,
  suggestResponse,
  fullAddress,
  roofPath,
  roofRequest,
  roofResponse,
  solarRequest,
  solarResponse,
  solarPath,
  solarFailure,
  locationPath,
  locationRequest,
  locationResponse,
  type SolarFailure,
} from '../shared/contracts/solar.ts'

const placeSchema = z.object({
  'place name': z.string().min(1),
  'state abbreviation': z.string().min(1),
  latitude: z
    .string()
    .nonempty()
    .pipe(z.coerce.number<string>().min(-90).max(90)),
  longitude: z
    .string()
    .nonempty()
    .pipe(z.coerce.number<string>().min(-180).max(180)),
})
const zipSchema = z.object({ places: z.array(placeSchema).min(1) })
export const pvMapper = z
  .object({
    errors: z.array(z.string()).length(0),
    outputs: z.object({
      ac_annual: z.number().nonnegative(),
      ac_monthly: z.array(z.number().nonnegative()).length(12),
    }),
  })
  .transform(({ outputs }) => ({
    annualProduction: outputs.ac_annual,
    monthlyProduction: outputs.ac_monthly,
  }))
  .pipe(solarResponse)

async function lookup(zip: string) {
  const response = await fetch('https://api.zippopotam.us/us/' + zip, {
    signal: AbortSignal.timeout(8000),
  })
  if (response.status === 404) return null
  if (!response.ok) throw new Error('ZIP service unavailable')
  return zipSchema.parse(await response.json()).places[0]
}

function fail(res: Response, code: SolarFailure['code']) {
  res
    .status(code === 'unavailable' ? 503 : 400)
    .json(solarFailure.parse({ code }))
}
export const solarRouter = Router()
solarRouter.post(locationPath, async (req, res) => {
  const input = locationRequest.safeParse(req.body)
  if (!input.success) return fail(res, 'location')
  try {
    const place = await lookup(input.data.zip)
    if (!place) return fail(res, 'location')
    res.json(
      locationResponse.parse({
        place: place['place name'] + ', ' + place['state abbreviation'],
      }),
    )
  } catch {
    fail(res, 'unavailable')
  }
})
export const roofMapper = z
  .object({
    coordinates: z.object({ x: z.number(), y: z.number() }),
    addressComponents: z.object({ zip: z.string() }),
    matchedAddress: z.string(),
  })
  .transform(({ coordinates, addressComponents, matchedAddress }) => ({
    center: { latitude: coordinates.y, longitude: coordinates.x },
    zip: addressComponents.zip,
    address: matchedAddress,
  }))
  .pipe(roofResponse)
const matches = z.object({
  result: z.object({ addressMatches: z.array(z.unknown()) }),
})
solarRouter.post(roofPath, async (req, res) => {
  res.set('Cache-Control', 'no-store')
  const input = roofRequest.safeParse(req.body)
  if (!input.success) return fail(res, 'location')
  try {
    const params = new URLSearchParams({
      address: input.data.address,
      benchmark: 'Public_AR_Current',
      format: 'json',
    })
    const response = await fetch(
      'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?' +
        params,
      { signal: AbortSignal.timeout(9000) },
    )
    if (!response.ok) throw Error()
    const candidates = matches.parse(await response.json()).result
      .addressMatches
    if (candidates.length !== 1) return fail(res, 'location')
    res.json(roofMapper.parse(candidates[0]))
  } catch {
    fail(res, 'unavailable')
  }
})
solarRouter.post(solarPath, async (req, res) => {
  const input = solarRequest.safeParse(req.body)
  if (!input.success) return fail(res, 'settings')
  const { zip, capacity, tilt, azimuth } = input.data
  try {
    const place = input.data.position ?? (await lookup(zip))
    if (!place) return fail(res, 'location')
    const query = new URLSearchParams({
      api_key: process.env.PVWATTS_API_KEY || 'DEMO_KEY',
      lat: String(place.latitude),
      lon: String(place.longitude),
      system_capacity: String(capacity),
      module_type: '0',
      array_type: '1',
      losses: '14',
      tilt: String(tilt),
      azimuth: String(azimuth),
    })
    const response = await fetch(
      'https://developer.nlr.gov/api/pvwatts/v8.json?' + query,
      { signal: AbortSignal.timeout(15000) },
    )
    if (!response.ok) return fail(res, 'unavailable')
    res.json(pvMapper.parse(await response.json()))
  } catch {
    fail(res, 'unavailable')
  }
})
export const suggestionMapper = z
  .object({
    suggestions: z.array(
      z.object({ text: z.string(), isCollection: z.boolean() }),
    ),
  })
  .transform(({ suggestions }) => ({
    addresses: [
      ...new Set(
        suggestions
          .filter((s) => !s.isCollection)
          .map((s) =>
            s.text.replace(/, USA$/i, '').replace(/, (\d{5})$/, ' $1'),
          )
          .filter((s) => fullAddress.safeParse(s).success),
      ),
    ].slice(0, 5),
  }))
  .pipe(suggestResponse)
solarRouter.post(suggestPath, async (req, res) => {
  res.set('Cache-Control', 'no-store')
  const input = suggestRequest.safeParse(req.body)
  if (!input.success) return fail(res, 'location')
  try {
    const params = new URLSearchParams({
      text: input.data.query,
      countryCode: 'USA',
      category: 'Point Address,Street Address',
      maxSuggestions: '5',
      f: 'json',
    })
    const response = await fetch(
      'https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/suggest?' +
        params,
      { signal: AbortSignal.timeout(5000) },
    )
    if (!response.ok) throw Error()
    res.json(suggestionMapper.parse(await response.json()))
  } catch {
    fail(res, 'unavailable')
  }
})
