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
    removeListener: (listener) => listener?.remove(),
    clearInstanceListeners() {},
    trigger: (target, name) => target.emit?.(name),
  }
  const settings = {}
  const libraries = { places, core: { event }, maps: {} }
  window.google.maps = Object.assign(window.google.maps, {
    event,
    places,
    Settings: { getInstance: () => settings },
    Target,
    point,
    importLibrary: async (name) => libraries[name] ?? {},
  })
  window.google.maps.__ib__?.()
}

/** Answers for Google in one page, and for our endpoints that ask Google. */
export async function useGoogle(page) {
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
}
