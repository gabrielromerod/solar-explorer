import { addImagery, attribution } from './imagery'
import { useEffect, useRef, useState, useEffectEvent } from 'react'
import L from 'leaflet'
import {
  countPath,
  countResponse,
  countRequest,
} from '../shared/contracts/solar'
import 'leaflet/dist/leaflet.css'
import { panelCenter, type Point, type Roof } from './roof'
export default function RoofMap({
  roof,
  change,
  planned,
  cloudAvailable,
  onCount,
}: {
  roof: Roof
  change: (roof: Roof) => void
  planned: boolean
  cloudAvailable: boolean
  onCount: (count: number) => void
}) {
  const [error, setError] = useState('')
  const [aim, setAim] = useState(false)
  const mapEl = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const center = roof.center
  const shot = roof.shot
  const [ready, setReady] = useState(false)
  const [counting, setCounting] = useState(false)
  const [summary, setSummary] = useState('')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  function capture() {
    const m = map.current
    if (!m || !ready) return
    try {
      const el = m.getContainer()
      const rect = el.getBoundingClientRect()
      const canvas = document.createElement('canvas')
      canvas.width = el.clientWidth
      canvas.height = el.clientHeight
      const ctx = canvas.getContext('2d')!
      let drawn = false
      for (const tile of el.querySelectorAll<HTMLImageElement>(
        'img.leaflet-tile-loaded',
      )) {
        const r = tile.getBoundingClientRect()
        if (
          !tile.naturalWidth ||
          !r.width ||
          r.bottom <= rect.top ||
          r.right <= rect.left ||
          r.left >= rect.right ||
          r.top >= rect.bottom
        )
          continue
        ctx.drawImage(
          tile,
          Math.round(r.x - rect.x),
          Math.round(r.y - rect.y),
          Math.ceil(r.width),
          Math.ceil(r.height),
        )
        drawn = true
      }
      if (!drawn) throw Error()
      const bounds = m.getBounds(),
        c = m.getCenter()
      change({
        ...roof,
        points: [],
        edge: undefined,
        shot: {
          url: canvas.toDataURL('image/jpeg', 0.95),
          center: { latitude: c.lat, longitude: c.lng },
          bounds: [
            [bounds.getSouth(), bounds.getWest()],
            [bounds.getNorth(), bounds.getEast()],
          ],
        },
      })
      setError('')
    } catch {
      setError(
        'Couldn’t capture this view. Zoom out and try again or use a photo.',
      )
    }
  }
  async function count() {
    if (!shot) return
    const controller = new AbortController()
    pending.current = controller
    setCounting(true)
    setSummary('')
    try {
      const response = await fetch(countPath, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify(
          countRequest.parse({ image: shot.url.split(',')[1] }),
        ),
      })
      if (!response.ok) throw Error()
      const { panels } = countResponse.parse(await response.json())
      if (controller.signal.aborted) return
      if (panels === null) {
        setSummary('The roof is unclear. Count by hand or retake the photo.')
        return
      }
      onCount(panels)
      setSummary(
        'Estimated count · ' + panels + '. Check the photo before continuing.',
      )
    } catch {
      if (!controller.signal.aborted)
        setSummary(
          'Couldn’t estimate the count. Tap each panel to count by hand.',
        )
    } finally {
      if (!controller.signal.aborted) setCounting(false)
    }
  }

  function mark(point: Point) {
    if (counting) return
    setSummary('')
    if (aim) {
      change({ ...roof, edge: point })
      setAim(false)
    } else change({ ...roof, points: [...roof.points, point] })
  }
  const pick = useEffectEvent(mark)
  const initialView = useEffectEvent(() => roof.points[0])
  useEffect(() => {
    if (!mapEl.current || !center) return
    const m = L.map(mapEl.current, {
      minZoom: 14,
      maxZoom: 22,
      doubleClickZoom: false,
      scrollWheelZoom: false,
    }).setView(initialView() ?? [center.latitude, center.longitude], 20)
    map.current = m
    if (shot) {
      const bounds = L.latLngBounds(...shot.bounds)
      L.imageOverlay(shot.url, bounds, { attribution }).addTo(m)
      m.fitBounds(bounds, { animate: false, padding: [0, 0] })
      m.setMinZoom(m.getZoom())
      m.setMaxBounds(bounds)
    } else {
      addImagery(m, setReady, setError)
    }
    m.on('click', (e) => {
      if (!shot) {
        m.setView(e.latlng, Math.min(m.getZoom() + 1, 22))
        return
      }
      pick([e.latlng.lat, e.latlng.lng])
    })
    const observer = new ResizeObserver(() => m.invalidateSize())
    observer.observe(mapEl.current)
    return () => {
      observer.disconnect()
      m.remove()
      map.current = null
    }
  }, [center, shot])
  useEffect(() => {
    const m = map.current
    if (!m) return
    const group = L.layerGroup().addTo(m)
    roof.points.forEach((point, index) => {
      const el = document.createElement('span')
      el.textContent = String(index + 1)
      L.marker(point, {
        interactive: false,
        keyboard: false,
        icon: L.divIcon({
          html: el,
          className: 'panelDot',
          iconSize: [20, 20],
        }),
      }).addTo(group)
    })
    if (roof.edge && roof.points.length) {
      const start = panelCenter(roof.points)
      L.polyline([start, roof.edge], {
        className: 'roofDirection',
        interactive: false,
      }).addTo(group)
      L.circleMarker(roof.edge, {
        radius: 5,
        className: 'roofDirection',
        interactive: false,
      }).addTo(group)
    }
    return () => {
      group.remove()
    }
  }, [roof])
  return (
    <div className="roofLookup">
      <p aria-live="polite">
        {!shot && !roof.points.length
          ? 'Center the roof and zoom in. Capture just your house.'
          : aim
            ? 'Tap the lower edge of the roof, in the direction the panels face.'
            : planned
              ? 'Tap once for each panel you want to add.'
              : 'Tap each panel to count it.'}
      </p>
      <div
        className="roofMap"
        ref={mapEl}
        aria-label="Aerial view. Pan with arrow keys and zoom with plus or minus."
      />
      {!shot ? (
        <button
          type="button"
          className="primary"
          disabled={!ready}
          onClick={capture}
        >
          Capture roof photo
        </button>
      ) : (
        <>
          <button
            disabled={counting}
            onClick={() => {
              setAim(false)
              setSummary('')
              setReady(false)
              change({ center: shot.center, points: [] })
            }}
          >
            Retake roof photo
          </button>
          {cloudAvailable && !planned && !roof.points.length && (
            <>
              <small>
                Send just this roof image to OpenAI for an estimated count.
              </small>
              <button className="primary" disabled={counting} onClick={count}>
                {counting ? 'Counting panels…' : 'Estimate panel count'}
              </button>
            </>
          )}
          {summary && <p role="status">{summary}</p>}
        </>
      )}
      {shot && (
        <div className="row">
          <b aria-live="polite">{roof.points.length} marked</b>
          <button
            onClick={() => {
              const m = map.current
              if (m) {
                const p = m.getCenter()
                mark([p.lat, p.lng])
              }
            }}
          >
            Mark center
          </button>
          <button
            disabled={!roof.points.length}
            onClick={() => {
              change({
                ...roof,
                points: roof.points.slice(0, -1),
                edge: undefined,
              })
              setAim(false)
            }}
          >
            Undo
          </button>
        </div>
      )}
      {roof.points.length > 0 && (
        <button className="secondary" onClick={() => setAim(!aim)}>
          {aim
            ? 'Cancel direction'
            : roof.edge
              ? 'Change roof direction'
              : 'Mark roof direction'}
        </button>
      )}
      <small>
        {planned
          ? 'Marks don’t confirm that panels will fit.'
          : 'Imagery may be out of date.'}
      </small>
      {error && <div role="alert">{error}</div>}
    </div>
  )
}
