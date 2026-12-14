import type { Position } from '../shared/contracts/solar.ts'
export type Point = [number, number]
type Roof = {
  shot?: { url: string; center: Position; bounds: [Point, Point] }
  center: Position
  points: Point[]
  edge?: Point
}
export type { Roof }
export function panelCenter(points: Point[]) {
  const [lat, lon] = points.reduce(
    ([y, x], [a, b]) => [y + a / points.length, x + b / points.length] as Point,
    [0, 0] as Point,
  )
  return [lat, lon] as Point
}
export function bearing(points: Point[], end: Point) {
  const [lat, lon] = panelCenter(points)
  const angle = Math.atan2(
    (end[1] - lon) * Math.cos((lat * Math.PI) / 180),
    end[0] - lat,
  )
  return (Math.round((angle * 180) / Math.PI) + 360) % 360
}
