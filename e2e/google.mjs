/** Where the stand-in finds every home: a roof in Corona. */
export const center = { latitude: 33.8753, longitude: -117.5664 }

/** Runs in the page instead of Google Maps, so tests never call the real one. */
function standIn() {
  class Target {
    #listeners = new Map()
    addListener(name, listener) {
      const all = this.#listeners.get(name) ?? new Set()
      this.#listeners.set(name, all.add(listener))
      return { remove: () => all.delete(listener) }
    }
    emit(name) {
      for (const listener of this.#listeners.get(name) ?? []) listener({})
    }
  }
  const point = ({ lat, lng }) => ({
    lat: () => lat,
    lng: () => lng,
    toJSON: () => ({ lat, lng }),
  })
  const places = {
    AutocompleteSessionToken: class {},
    AutocompleteSuggestion: {
      async fetchAutocompleteSuggestions(request) {
        window.searches = [...(window.searches ?? []), request]
        return {
          suggestions: ['Corona', 'Covina'].map((city) => ({
            placePrediction: {
              text: { text: `${request.input} Main St, ${city}, CA, USA` },
            },
          })),
        }
      },
    },
  }
  const event = {
    addListener: (target, name, listener) => target.addListener(name, listener),
    removeListener: (listener) => listener?.remove(),
    clearInstanceListeners() {},
    trigger: (target, name) => target.emit?.(name),
  }
  class FakeMap extends Target {
    #options
    constructor(div, options) {
      super()
      this.div = div
      this.#options = { ...options }
      this.shapes = new Set()
      window.testMap = this
      setTimeout(() => {
        this.emit('tilesloaded')
      }, 50)
    }
    setOptions(options) {
      Object.assign(this.#options, options)
    }
    moveCamera(camera) {
      this.setOptions(camera)
      this.emit('center_changed')
      this.emit('bounds_changed')
    }
    getDiv = () => this.div
    getCenter = () => point(this.#options.center)
    getZoom = () => this.#options.zoom
    getHeading = () => 0
    getTilt = () => 0
    getBounds = () => ({
      toJSON: () => ({ north: 0, south: 0, east: 0, west: 0 }),
    })
  }
  class Polygon {
    #map = null
    setMap(map) {
      ;(map ?? this.#map)?.shapes[map ? 'add' : 'delete'](this)
      this.#map = map
    }
  }
  const settings = {}
  const libraries = { places, core: { event }, maps: { Map: FakeMap, Polygon } }
  window.google.maps = Object.assign(window.google.maps, {
    event,
    places,
    Settings: { getInstance: () => settings },
    Map: FakeMap,
    Polygon,
    importLibrary: async (name) => libraries[name] ?? {},
  })
  window.google.maps.__ib__?.()
}

const corner = (x, y) => ({
  latitude: center.latitude + y / 100_000,
  longitude: center.longitude + x / 100_000,
})
const square = (x) => [
  [
    corner(x, 0),
    corner(x + 4, 0),
    corner(x + 4, 4),
    corner(x, 4),
    corner(x, 0),
  ],
]
export const roofs = {
  found: {
    status: 'found',
    areas: [square(0), square(6)],
    squareMeters: 35.3,
    estimatedCount: 18,
    capturedOn: '2025-03-14',
    planes: [
      { tilt: 22, direction: 182, share: 0.7 },
      { tilt: 21, direction: 268, share: 0.3 },
    ],
  },
  noneFound: { status: 'none-found' },
  wrongBuilding: { status: 'wrong-building' },
}

/** Answers for Google in one page, and for our endpoints that ask Google. */
export async function standInForGoogle(page) {
  await page.route('https://maps.googleapis.com/**', (route) =>
    route.request().url().includes('/maps/api/js?')
      ? route.fulfill({
          contentType: 'text/javascript',
          body: `(${standIn})()`,
        })
      : route.fulfill({ body: '' }),
  )
  await page.route('**/api/address', (route) =>
    route.fulfill({
      json: {
        address: route.request().postDataJSON().address,
        placeId: 'test-place',
        center,
        inSceArea: true,
      },
    }),
  )
  await page.route('**/api/roof', (route) =>
    route.fulfill({ json: roofs.found }),
  )
  await page.route('**/api/production', (route) =>
    route.fulfill({
      json: {
        monthly: [90, 100, 130, 150, 160, 160, 165, 160, 140, 120, 95, 85],
        // By standard time, from 7 am to 5 pm.
        typicalDays: Array(12).fill([
          0, 0, 0, 0, 0, 0, 0, 0.1, 0.3, 0.5, 0.65, 0.75, 0.75, 0.65, 0.5, 0.3,
          0.1, 0, 0, 0, 0, 0, 0, 0,
        ]),
      },
    }),
  )
}
