import { z } from 'zod'
import { positionSchema, type Position } from '../../shared/contracts/home.ts'
import { maxPlanes, type RoofPlane } from '../../shared/contracts/production.ts'
import { planning } from '../../shared/rates/assumptions.ts'

/** Google leaves out a zero, such as the direction of a flat roof. */
const zero = z.number().default(0)

/** Google's model of a roof: its sides, and panels it would place on them. */
export const roofModel = z.object({
  roofSegmentStats: z
    .array(
      z.object({
        pitchDegrees: zero,
        azimuthDegrees: zero,
        center: positionSchema,
      }),
    )
    .default([]),
  /** The best spots come first. These aren't panels that exist. */
  solarPanels: z
    .array(z.object({ center: positionSchema, segmentIndex: zero }))
    .default([]),
})
type RoofModel = z.infer<typeof roofModel>

/** An installed area: its outline, and its size in square meters. */
type Installed = { outline: Position[]; squareMeters: number }

const distance = (a: Position, b: Position) =>
  Math.hypot(
    a.latitude - b.latitude,
    (a.longitude - b.longitude) * Math.cos((a.latitude * Math.PI) / 180),
  )

/** Whether a line going east from the point crosses the outline an odd number of times. */
function isInside(point: Position, outline: Position[]) {
  let inside = false
  for (let i = 1; i < outline.length; i++) {
    const [a, b] = [outline[i - 1]!, outline[i]!]
    if (a.latitude > point.latitude === b.latitude > point.latitude) continue
    const crossing =
      a.longitude +
      ((point.latitude - a.latitude) / (b.latitude - a.latitude)) *
        (b.longitude - a.longitude)
    if (point.longitude < crossing) inside = !inside
  }
  return inside
}

const middle = (outline: Position[]): Position => {
  const points = outline.slice(1)
  const mean = (of: (point: Position) => number) =>
    points.reduce((sum, point) => sum + of(point), 0) / points.length
  return {
    latitude: mean(({ latitude }) => latitude),
    longitude: mean(({ longitude }) => longitude),
  }
}

/**
 * The sides of the roof that hold the panels, with the share on each. Google
 * doesn't say which side an installed area is on, so we look at the spots it
 * modeled inside that area. Without installed panels, we use its best spots.
 */
export function planesOf(
  { roofSegmentStats, solarPanels }: RoofModel,
  installed: Installed[],
): RoofPlane[] | undefined {
  const spots = solarPanels.filter(
    ({ segmentIndex }) => roofSegmentStats[segmentIndex],
  )
  const weights = new Map<number, number>()
  const add = (sides: number[], weight: number) => {
    for (const side of sides)
      weights.set(side, (weights.get(side) ?? 0) + weight / sides.length)
  }
  if (installed.length)
    for (const { outline, squareMeters } of installed) {
      const within = spots.filter(({ center }) => isInside(center, outline))
      const from = middle(outline)
      const nearest = [
        ...(spots.length
          ? spots
          : roofSegmentStats.map(({ center }, segmentIndex) => ({
              center,
              segmentIndex,
            }))),
      ].sort((a, b) => distance(a.center, from) - distance(b.center, from))[0]
      add(
        (within.length ? within : nearest ? [nearest] : []).map(
          ({ segmentIndex }) => segmentIndex,
        ),
        squareMeters,
      )
    }
  else
    add(
      spots
        .slice(0, planning.usualPanels)
        .map(({ segmentIndex }) => segmentIndex),
      1,
    )

  const largest = [...weights].sort((a, b) => b[1] - a[1]).slice(0, maxPlanes)
  const total = largest.reduce((sum, [, weight]) => sum + weight, 0)
  if (!total) return undefined
  return largest.map(([side, weight]) => {
    const { pitchDegrees, azimuthDegrees } = roofSegmentStats[side]!
    return {
      tilt: Math.min(90, Math.max(0, pitchDegrees)),
      direction: ((azimuthDegrees % 360) + 360) % 360,
      share: weight / total,
    }
  })
}
