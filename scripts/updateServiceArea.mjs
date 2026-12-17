// Downloads the outlines the server uses to tell whether SCE serves a home.
// node scripts/updateServiceArea.mjs
import { writeFile } from 'node:fs/promises'

const source =
  'https://services3.arcgis.com/bWPjFyq029ChCGur/ArcGIS/rest/services/ElectricLoadServingEntities_IOU_POU/FeatureServer/0'
const query = new URLSearchParams({
  where: '1=1',
  outFields: 'Utility',
  outSR: '4326',
  // About 400 meters, because the boundaries themselves are approximate.
  maxAllowableOffset: '0.004',
  geometryPrecision: '3',
  f: 'geojson',
})
const get = async (url) => {
  const response = await fetch(url)
  if (!response.ok) throw Error(`The source answered ${response.status}`)
  return response.json()
}
const { editingInfo } = await get(source + '?f=json')
const { features } = await get(`${source}/query?${query}`)

const areas = features.flatMap(({ properties, geometry }) =>
  (geometry?.type === 'Polygon'
    ? [geometry.coordinates]
    : (geometry?.coordinates ?? [])
  ).map((rings) => ({ utility: properties.Utility, rings })),
)
const longitudes = (rings) => rings[0].map(([longitude]) => longitude)
const latitudes = (rings) => rings[0].map(([, latitude]) => latitude)
const sce = areas.filter(
  ({ utility }) => utility === 'Southern California Edison',
)
const bounds = {
  west: Math.min(...sce.flatMap(({ rings }) => longitudes(rings))),
  south: Math.min(...sce.flatMap(({ rings }) => latitudes(rings))),
  east: Math.max(...sce.flatMap(({ rings }) => longitudes(rings))),
  north: Math.max(...sce.flatMap(({ rings }) => latitudes(rings))),
}
// These sell to water agencies and cities, not to homes.
const wholesale =
  /Metropolitan Water|Eastside Power|Resource Pooling|Hetch Hetchy/
// City utilities sit inside SCE's outline. Those elsewhere aren't needed.
const others = areas.filter(
  ({ utility, rings }) =>
    utility !== 'Southern California Edison' &&
    !wholesale.test(utility) &&
    Math.max(...longitudes(rings)) > bounds.west &&
    Math.min(...longitudes(rings)) < bounds.east &&
    Math.max(...latitudes(rings)) > bounds.south &&
    Math.min(...latitudes(rings)) < bounds.north,
)
const updated = new Date(editingInfo.dataLastEditDate).toISOString()
const data = {
  source: 'California Energy Commission, Electric Load Serving Entities',
  url: source,
  updatedOn: updated.slice(0, 10),
  sce: sce.map(({ rings }) => rings),
  others: others.map(({ rings }) => rings),
}
await writeFile(
  new URL('../server/serviceArea.json', import.meta.url),
  JSON.stringify(data) + '\n',
)
console.log('Suggestions look inside', bounds)
console.log(
  `${sce.length} SCE areas, ${others.length} others: ${[...new Set(others.map(({ utility }) => utility))].join(', ')}`,
)
