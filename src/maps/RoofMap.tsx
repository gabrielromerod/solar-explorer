import {
  APILoadingStatus,
  Map,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps'
import { useEffect, useEffectEvent } from 'react'
import type { Position } from '../../shared/contracts/home'
import type { RoofResult } from '../../shared/contracts/roof'
import GoogleMaps from './GoogleMaps'
import { useRefused } from './refused'

type Areas = Extract<RoofResult, { status: 'found' }>['areas']
type Props = {
  center: Position
  /** Where the map points, as the person moves it. */
  onMove: (center: Position) => void
  /** The picture arrived, so the person can tell which roof it is. */
  onSeen: () => void
  /** The panels to outline. Without them, a box marks the roof to check. */
  areas?: Areas
  /** The map can't be used, so the person has to count the panels. */
  onFail: () => void
}

const toGoogle = ({ latitude, longitude }: Position) => ({
  lat: latitude,
  lng: longitude,
})
const revealMs = 900

/** A satellite picture that people move until their roof is in the box. */
export default function RoofMap(props: Props) {
  return (
    <GoogleMaps>
      <Satellite {...props} />
    </GoogleMaps>
  )
}

function Satellite({ center, onMove, onSeen, areas, onFail }: Props) {
  const refused = useRefused()
  const status = useApiLoadingStatus()
  const failed = refused || status === APILoadingStatus.FAILED
  const fail = useEffectEvent(onFail)
  useEffect(() => {
    if (failed) fail()
  }, [failed])

  return (
    <div className="stage">
      <div
        className="map"
        role="region"
        aria-label="Satellite map of your roof"
      >
        <Map
          defaultCenter={toGoogle(center)}
          defaultZoom={20}
          maxZoom={21}
          minZoom={16}
          mapTypeId="satellite"
          tilt={0}
          disableDefaultUI
          zoomControl
          clickableIcons={false}
          gestureHandling="greedy"
          onCameraChanged={({ detail }) =>
            onMove({
              latitude: detail.center.lat,
              longitude: detail.center.lng,
            })
          }
          onTilesLoaded={onSeen}
        />
        {areas ? <Outlines areas={areas} /> : <span className="target" />}
      </div>
    </div>
  )
}

/** Draws the panel areas one after another, or all at once without motion. */
function Outlines({ areas }: { areas: Areas }) {
  const map = useMap()
  useEffect(() => {
    if (!map) return
    const solar = getComputedStyle(document.documentElement).getPropertyValue(
      '--solar',
    )
    const shapes = areas.map(
      (rings) =>
        new google.maps.Polygon({
          paths: rings.map((ring) => ring.map(toGoogle)),
          clickable: false,
          strokeColor: solar,
          strokeWeight: 3,
          fillColor: solar,
          fillOpacity: 0.25,
        }),
    )
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const timers = shapes.map((shape, i) =>
      setTimeout(
        () => shape.setMap(map),
        still ? 0 : (i * revealMs) / shapes.length,
      ),
    )
    return () => {
      timers.forEach(clearTimeout)
      shapes.forEach((shape) => shape.setMap(null))
    }
  }, [map, areas])
  return null
}
