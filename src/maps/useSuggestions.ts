import { useMapsLibrary } from '@vis.gl/react-google-maps'
import { useEffect, useRef, useState } from 'react'
import { sceBounds } from '../../shared/contracts/home'

const pause = 250
const shortest = 4

/** Suggests home addresses in the rectangle around SCE's area. */
export function useSuggestions(text: string) {
  const places = useMapsLibrary('places')
  const [found, setFound] = useState<{ text: string; list: string[] }>()
  // Geocoding does not complete a Places session. Budget for each request.
  const session = useRef<google.maps.places.AutocompleteSessionToken>(null)
  const input = text.trim()
  const ready = places !== null && input.length >= shortest

  useEffect(() => {
    if (!places || !ready) return
    let current = true
    const timer = setTimeout(async () => {
      session.current ??= new places.AutocompleteSessionToken()
      try {
        const { suggestions } =
          await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input,
            sessionToken: session.current,
            includedPrimaryTypes: ['street_address', 'premise', 'subpremise'],
            includedRegionCodes: ['us'],
            locationRestriction: sceBounds,
          })
        const list = suggestions.flatMap(({ placePrediction }) =>
          placePrediction
            ? [placePrediction.text.text.replace(/, USA$/, '')]
            : [],
        )
        if (current) setFound({ text: input, list })
      } catch (cause) {
        // Typing the whole address still works.
        console.warn('Google didn’t suggest addresses.', cause)
      }
    }, pause)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [places, ready, input])

  return {
    list: ready && found?.text === input ? found.list : [],
    endSession: () => {
      session.current = null
    },
  }
}
