import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { addImagery } from './imagery'
import type { Position } from '../shared/contracts/solar'
export default function HomePin({
  center,
  confirm,
  back,
  skip,
}: {
  center: Position
  confirm: (position: Position) => void
  back: () => void
  skip: () => void
}) {
  const element = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const [point, setPoint] = useState<Position>()
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!element.current) return
    const m = L.map(element.current, {
      minZoom: 15,
      maxZoom: 22,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      zoomAnimation: false,
    }).setView([center.latitude, center.longitude], 18)
    map.current = m
    addImagery(m, setReady, setError)
    const pin = L.circleMarker([0, 0], {
      className: 'homePin',
      radius: 9,
      interactive: false,
    })
    const select = (p: L.LatLng) => {
      pin.setLatLng(p).addTo(m)
      setPoint({ latitude: p.lat, longitude: p.lng })
      m.setView(p, Math.max(m.getZoom(), 20), { animate: false })
    }
    m.on('click', (e) => select(e.latlng))
    m.on('keypress', (e) => {
      if (e.originalEvent.key === 'Enter') select(m.getCenter())
    })
    const resize = new ResizeObserver(() => m.invalidateSize())
    resize.observe(element.current)
    return () => {
      resize.disconnect()
      m.remove()
      map.current = null
    }
  }, [center])
  return (
    <>
      <p className="pinPrompt" aria-live="polite">
        {point
          ? 'Is the orange dot on your roof? Tap again to move it.'
          : 'Tap your roof or center it and select Mark center.'}
      </p>
      <div
        className="roofMap homeMap"
        ref={element}
        aria-label="Home location. Pan with arrow keys and use plus or minus to zoom."
      />
      {error ? (
        <div role="alert">{error}</div>
      ) : (
        <button
          className="link markCenter"
          type="button"
          onClick={() => {
            const m = map.current
            if (m) m.fire('click', { latlng: m.getCenter() })
          }}
        >
          Mark center
        </button>
      )}
      <div className="questionActions">
        <button type="button" onClick={back}>
          ← Edit address
        </button>
        {error ? (
          <button type="button" onClick={skip}>
            Continue without map →
          </button>
        ) : (
          <button
            type="button"
            className="primary"
            disabled={!point || !ready}
            onClick={() => {
              if (point) confirm(point)
            }}
          >
            Confirm home →
          </button>
        )}
      </div>
    </>
  )
}
