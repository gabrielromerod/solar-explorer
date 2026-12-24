import { APIProvider } from '@vis.gl/react-google-maps'
import type { ReactNode } from 'react'
import { mapsKey } from './key'

/** Loads Google Maps for what is inside it. Check `mapsKey` first. */
export default function GoogleMaps({ children }: { children: ReactNode }) {
  return (
    <APIProvider apiKey={mapsKey} region="US" language="en">
      {children}
    </APIProvider>
  )
}
