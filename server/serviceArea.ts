import type { Position } from '../shared/contracts/home.ts'
import areas from './serviceArea.json' with { type: 'json' }

/** An outline and any holes in it, as pairs of longitude and latitude. */
type Area = number[][][]

function insideRing({ longitude, latitude }: Position, ring: number[][]) {
  let inside = false
  for (let i = 1; i < ring.length; i++) {
    const [x1 = 0, y1 = 0] = ring[i - 1]!
    const [x2 = 0, y2 = 0] = ring[i]!
    const crosses =
      y1 > latitude !== y2 > latitude &&
      longitude < ((x2 - x1) * (latitude - y1)) / (y2 - y1) + x1
    if (crosses) inside = !inside
  }
  return inside
}
/** Inside the outline and one hole is an even number, so it's outside. */
const insideAny = (point: Position, list: Area[]) =>
  list.some((area) => area.filter((ring) => insideRing(point, ring)).length % 2)

/** Whether SCE probably serves a home, rather than a city utility inside it. */
export const inSceArea = (point: Position) =>
  insideAny(point, areas.sce) && !insideAny(point, areas.others)
