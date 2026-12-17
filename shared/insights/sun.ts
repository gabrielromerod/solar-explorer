import type { Source } from '../contracts/analysis.ts'
import type { Position } from '../contracts/home.ts'

export const sunSource = {
  label: 'NOAA solar calculator',
  url: 'https://gml.noaa.gov/grad/solcalc/calcdetails.html',
  checkedDate: '2026-12-16',
} as const satisfies Source

const rad = (degrees: number) => (degrees * Math.PI) / 180
const deg = (radians: number) => (radians * 180) / Math.PI
const dayLength = 24 * 60
/** The sun's center at sunrise, with its radius and bending by the air. */
const horizon = 90.833

/** NOAA's equations: the sun's tilt and how far noon is from 12:00. */
function sunAt(julianDay: number) {
  const t = (julianDay - 2451545) / 36525
  const longitude = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360
  const anomaly = 357.52911 + t * (35999.05029 - 0.0001537 * t)
  const orbit = 0.016708634 - t * (0.000042037 + 0.0000001267 * t)
  const center =
    Math.sin(rad(anomaly)) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(rad(2 * anomaly)) * (0.019993 - 0.000101 * t) +
    Math.sin(rad(3 * anomaly)) * 0.000289
  const node = rad(125.04 - 1934.136 * t)
  const apparent = longitude + center - 0.00569 - 0.00478 * Math.sin(node)
  const seconds = 21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))
  const tilt = rad(23 + (26 + seconds / 60) / 60 + 0.00256 * Math.cos(node))
  const y = Math.tan(tilt / 2) ** 2
  const [l, m] = [rad(longitude), rad(anomaly)]
  const equation =
    4 *
    deg(
      y * Math.sin(2 * l) -
        2 * orbit * Math.sin(m) +
        4 * orbit * y * Math.sin(m) * Math.cos(2 * l) -
        0.5 * y * y * Math.sin(4 * l) -
        1.25 * orbit * orbit * Math.sin(2 * m),
    )
  return {
    declination: Math.asin(Math.sin(tilt) * Math.sin(rad(apparent))),
    equation,
  }
}

/**
 * When the sun rises and sets on a date such as "2026-06-21". The answer is
 * two moments, so the caller chooses the time zone.
 */
export function sunTimes(date: string, { latitude, longitude }: Position) {
  const midnight = Date.parse(date + 'T00:00Z')
  const julianDay = midnight / (dayLength * 60_000) + 2440587.5
  const edge = (side: 1 | -1) => {
    // California's noon is about 20:00 UTC. A second pass uses the result.
    let minutes = 720 - 4 * longitude
    for (let pass = 0; pass < 3; pass++) {
      const { declination, equation } = sunAt(julianDay + minutes / dayLength)
      const angle = deg(
        Math.acos(
          Math.cos(rad(horizon)) /
            (Math.cos(rad(latitude)) * Math.cos(declination)) -
            Math.tan(rad(latitude)) * Math.tan(declination),
        ),
      )
      minutes = 720 - 4 * (longitude + side * angle) - equation
    }
    return new Date(midnight + minutes * 60_000)
  }
  return { sunrise: edge(1), sunset: edge(-1) }
}
