import L from 'leaflet'
const service =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer'
export const attribution =
  'Esri · Vantor · Earthstar Geographics · GIS User Community'

// Check coverage around the roof before requesting a finer native tile level.
export function addImagery(
  map: L.Map,
  onReady: (ready: boolean) => void,
  onError: (message: string) => void,
) {
  const layer = L.tileLayer(service + '/tile/{z}/{y}/{x}', {
    crossOrigin: 'anonymous',
    maxNativeZoom: 19,
    maxZoom: 22,
    attribution,
  })
  let failed = false
  const controller = new AbortController()
  layer.on('loading', () => {
    failed = false
    onReady(false)
    onError('')
  })
  layer.on('load', () => onReady(!failed))
  layer.on('tileerror', () => {
    failed = true
    onReady(false)
    if ((layer.options.maxNativeZoom ?? 19) > 19) {
      layer.options.maxNativeZoom = 19
      map.setZoom(19)
    } else onError('Imagery unavailable. Zoom out or try again.')
  })
  layer.addTo(map)
  async function improve() {
    const point = map.project(map.getCenter(), 20).divideBy(256).floor()
    try {
      const response = await fetch(
        service +
          '/tilemap/20/' +
          (point.y - 2) +
          '/' +
          (point.x - 2) +
          '/5/5?f=json',
        { signal: controller.signal },
      )
      if (!response.ok) return
      const { data } = await response.json()
      if (
        controller.signal.aborted ||
        !Array.isArray(data) ||
        data.length !== 25 ||
        !data.every((n) => n === 1)
      )
        return
      layer.options.maxNativeZoom = 20
      if (map.getZoom() >= 20) {
        layer.remove()
        layer.addTo(map)
      }
    } catch {
      /* Keep standard imagery when the availability service is offline. */
    }
  }
  void improve()
  map.once('unload', () => controller.abort())
}
