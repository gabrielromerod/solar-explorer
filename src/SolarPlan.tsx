import type { SavedSolar, ConfirmedHome } from '../shared/contracts/profile'
import { bearing, type Roof } from './roof'
import type { Home } from '../shared/contracts/bill'
import { lazy, Suspense, useState, useEffect, useRef } from 'react'
import {
  solarPath,
  solarRequest,
  solarResponse,
  solarFailure,
} from '../shared/contracts/solar.ts'

const RoofMap = lazy(() => import('./RoofMap'))
const months = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
const format = (n: number) =>
  n.toLocaleString('en-US', { maximumFractionDigits: 1 })
const messages = {
  location:
    'We couldn’t match that address. Check the street, city and ZIP code.',
  settings:
    'Check the system size, roof tilt and direction before calculating again.',
  unavailable:
    'The estimate service is unavailable. Your entries are still here. Retry or edit your settings.',
}
type Step = 'system' | 'roof' | 'results'
export default function SolarPlan({
  initial,
  saveEstimate,
  close,
  returnLabel,
  evMonthly,
  confirmed,
  cloudAvailable = false,
  changeLocation,
  readings = [],
  simulate = false,
}: {
  initial?: SavedSolar
  saveEstimate: (estimate: SavedSolar) => void
  close: () => void
  returnLabel: string
  evMonthly?: number
  confirmed: ConfirmedHome
  cloudAvailable?: boolean
  changeLocation: () => void
  readings?: Home[]
  simulate?: boolean
}) {
  const [step, setStep] = useState<Step>(initial ? 'results' : 'roof')
  const [planned, setPlanned] = useState(initial?.array?.planned ?? false)
  const { zip, address: locationLabel } = confirmed
  const [capacity, setCapacity] = useState(
    String(initial?.request.capacity ?? 5),
  )
  const [tilt, setTilt] = useState(String(initial?.request.tilt ?? 20))
  const [direction, setDirection] = useState(
    String(initial?.request.azimuth ?? 180),
  )
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<keyof typeof messages | null>(null)
  const [estimate, setEstimate] = useState<SavedSolar | undefined>(initial)
  const result = estimate?.production
  const [actual, setActual] = useState<string[]>(() => {
    const year = readings.at(-1)?.month.slice(0, 4)
    return months.map((_, i) =>
      String(
        readings.find(
          (r) =>
            r.zip === zip &&
            r.month === year + '-' + String(i + 1).padStart(2, '0'),
        )?.generation ?? '',
      ),
    )
  })
  const [compare, setCompare] = useState(actual.some(Boolean))
  const [image, setImage] = useState('')
  const [photoError, setPhotoError] = useState(false)
  const [areas, setAreas] = useState<{ x: number; y: number }[]>([])
  function markPhoto(points: typeof areas) {
    setAreas(points)
    setPanels(points.length ? String(points.length) : '')
  }
  const [watts, setWatts] = useState(String(initial?.array?.watts ?? 400))
  const [panels, setPanels] = useState(String(initial?.array?.panels ?? ''))
  const [roof, setRoof] = useState<Roof | undefined>(() => {
    const center = initial?.request.position ?? confirmed.center
    return center ? { center, points: [] } : undefined
  })
  const position = roof?.points.length
    ? { latitude: roof.points[0]![0], longitude: roof.points[0]![1] }
    : (roof?.shot?.center ?? roof?.center)
  function mark(next?: Roof) {
    setRoof(next)
    setPanels(next?.points.length ? String(next.points.length) : '')
    if (next?.edge && next.points.length)
      setDirection(String(bearing(next.points, next.edge)))
    else if (roof?.edge) setDirection('180')
  }
  const request = useRef<AbortController | null>(null)
  const failOnce = useRef(simulate)
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    title.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [step])
  useEffect(
    () => () => {
      if (image) URL.revokeObjectURL(image)
    },
    [image],
  )
  function move(next: Step) {
    request.current?.abort()
    setPending(false)
    setError(null)
    setStep(next)
  }
  async function submit() {
    const parsed = solarRequest.safeParse({
      zip,
      position,
      capacity: Number(capacity),
      tilt: Number(tilt),
      azimuth: Number(direction),
    })
    if (!parsed.success) {
      setError('settings')
      return
    }
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setError(null)
    try {
      if (failOnce.current) {
        failOnce.current = false
        setError('unavailable')
        return
      }
      const response = await fetch(solarPath, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(26000),
        ]),
      })
      const data: unknown = await response.json()
      if (controller.signal.aborted) return
      if (!response.ok) {
        const { code } = solarFailure.parse(data)
        setError(code)
        return
      }
      setEstimate({
        home: confirmed,
        request: parsed.data,
        production: solarResponse.parse(data),
        array:
          panels && Number(capacity) === size
            ? { panels: Number(panels), watts: Number(watts), planned }
            : undefined,
      })
      setStep('results')
    } catch {
      if (!controller.signal.aborted) setError('unavailable')
    } finally {
      if (!controller.signal.aborted) setPending(false)
    }
  }
  const size = (Number(panels) * Number(watts)) / 1000
  const [showMonths, setShowMonths] = useState(false)
  const maximum = result ? Math.max(...result.monthlyProduction, 1) : 1
  return (
    <>
      <div key={step} className="reportTitle solarTitle">
        <div className="row">
          <small>Rooftop solar</small>
          <button onClick={close}>Back to {returnLabel}</button>
        </div>
        <h1 tabIndex={-1} ref={title}>
          {
            {
              system: 'Your solar system',
              roof: roof ? 'Count your solar panels' : 'Your solar panels',
              results: 'Solar production',
            }[step]
          }
        </h1>
      </div>
      {step === 'system' ? (
        <>
          <article className="solarForm">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void submit()
              }}
            >
              <fieldset disabled={pending}>
                <div className="row">
                  <b>{locationLabel}</b>
                  <button type="button" onClick={changeLocation}>
                    Change location
                  </button>
                </div>
                <label>
                  System size (kW)
                  <input
                    required
                    type="number"
                    inputMode="decimal"
                    min="0.05"
                    max="500000"
                    step="any"
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="link"
                  onClick={() => move('roof')}
                >
                  Edit roof and panel count →
                </button>
                <label>
                  Roof tilt (degrees)
                  <input
                    required
                    type="number"
                    min="0"
                    max="90"
                    step="any"
                    value={tilt}
                    onChange={(e) => setTilt(e.target.value)}
                  />
                </label>
                <label>
                  Panel direction
                  <select
                    value={direction}
                    onChange={(e) => setDirection(e.target.value)}
                  >
                    {Number(direction) % 45 !== 0 && (
                      <option value={direction}>
                        Marked direction · {direction}°
                      </option>
                    )}
                    {[
                      'North',
                      'Northeast',
                      'East',
                      'Southeast',
                      'South',
                      'Southwest',
                      'West',
                      'Northwest',
                    ].map((name, i) => (
                      <option key={name} value={i * 45}>
                        {name} · {i * 45}°
                      </option>
                    ))}
                  </select>
                </label>
              </fieldset>
              {error && <div role="alert">{messages[error]}</div>}
              {pending ? (
                <>
                  <div className="calculating" role="status">
                    Calculating solar production…
                  </div>
                  <button type="button" onClick={() => move(step)}>
                    Cancel
                  </button>
                </>
              ) : (
                <button className="primary">
                  {error === 'unavailable'
                    ? 'Retry'
                    : result
                      ? 'Recalculate'
                      : 'Calculate production'}
                </button>
              )}
            </form>
          </article>
          <article>
            <h2>Roof settings</h2>
            <p>
              {roof?.edge
                ? 'Direction comes from your marks.'
                : 'Choose the direction your panels face.'}{' '}
              Use 20° if you don’t know the tilt.
            </p>
            <details>
              <summary>How we estimate production</summary>
              <p>
                PVWatts uses local weather, standard panels, a fixed roof mount
                and 14% system losses.
              </p>
            </details>
          </article>
        </>
      ) : step === 'roof' ? (
        <>
          <article className="solarForm">
            <div className="row">
              <h2>{locationLabel}</h2>
              <button onClick={changeLocation}>Change location</button>
            </div>
            {roof && !image && (
              <Suspense
                fallback={
                  <div className="calculating" role="status">
                    Loading map tools…
                  </div>
                }
              >
                <RoofMap
                  key={String(planned)}
                  cloudAvailable={cloudAvailable}
                  onCount={(n) => setPanels(String(n))}
                  roof={roof}
                  change={mark}
                  planned={planned}
                />
              </Suspense>
            )}
            <details open={!!image || !roof}>
              <summary>Use my own photo</summary>
              <label>
                Roof photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (!file) return
                    if (roof) mark({ center: roof.center, points: [] })
                    setAreas([])
                    setPanels('')
                    setPhotoError(
                      !['image/jpeg', 'image/png', 'image/webp'].includes(
                        file.type,
                      ),
                    )
                    setImage(URL.createObjectURL(file))
                    e.target.value = ''
                  }}
                />
              </label>
              {photoError ? (
                <div role="alert">
                  Choose a readable JPG, PNG or WebP image, or enter the count
                  without a photo.
                  <button
                    onClick={() => {
                      setPhotoError(false)
                      setImage('')
                    }}
                  >
                    Remove photo
                  </button>
                </div>
              ) : (
                image && (
                  <>
                    <p>Tap each panel, or enter the count below.</p>
                    <button
                      type="button"
                      className="roofPhoto"
                      aria-label="Mark a panel on your roof photo"
                      onClick={(e) => {
                        const { left, top, width, height } =
                          e.currentTarget.getBoundingClientRect()
                        const x = e.detail ? (e.clientX - left) / width : 0.5
                        const y = e.detail ? (e.clientY - top) / height : 0.5
                        markPhoto([...areas, { x, y }])
                      }}
                    >
                      <img
                        src={image}
                        alt="Your roof"
                        draggable={false}
                        onError={() => setPhotoError(true)}
                      />
                      {areas.map(({ x, y }, i) => (
                        <span
                          key={i}
                          style={{ left: x * 100 + '%', top: y * 100 + '%' }}
                          aria-hidden="true"
                        >
                          {i + 1}
                        </span>
                      ))}
                    </button>
                    <div className="row">
                      <b role="status">{areas.length} marked</b>
                      {areas.length > 0 && (
                        <button onClick={() => markPhoto(areas.slice(0, -1))}>
                          Undo
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setImage('')
                          setAreas([])
                          setPanels('')
                        }}
                      >
                        Remove photo
                      </button>
                    </div>
                  </>
                )
              )}
            </details>
          </article>
          <article className="solarForm">
            <h2>Panel details</h2>
            <label className="panelMode">
              <input
                type="checkbox"
                checked={planned}
                onChange={(e) => {
                  setPlanned(e.target.checked)
                  setAreas([])
                  mark(
                    roof ? { ...roof, edge: undefined, points: [] } : undefined,
                  )
                }}
              />
              Plan a new installation
            </label>
            {panels && <small>Switching modes clears the count.</small>}

            <form
              onSubmit={(e) => {
                e.preventDefault()
                setCapacity(String(size))
                move('system')
              }}
            >
              <label>
                Panel count
                <input
                  type="number"
                  min={1}
                  required
                  value={panels}
                  onChange={(e) => {
                    if (areas.length) setAreas([])
                    if (roof?.points.length)
                      mark({ ...roof, points: [], edge: undefined })
                    setPanels(e.target.value)
                  }}
                />
              </label>
              <label>
                Watts per panel
                <input
                  type="number"
                  min="1"
                  required
                  value={watts}
                  onChange={(e) => setWatts(e.target.value)}
                />
              </label>
              {size > 0 && <output>System size · {size} kW</output>}
              {panels === '0' && !planned ? (
                <p role="status">
                  No existing panels. Choose “Plan a new installation” to
                  estimate a new system.
                </p>
              ) : (
                <button className="primary">Check tilt and direction</button>
              )}
              <button
                type="button"
                onClick={() => {
                  setAreas([])
                  mark(
                    roof ? { ...roof, points: [], edge: undefined } : undefined,
                  )
                  move('system')
                }}
              >
                Use a system size instead
              </button>
            </form>
          </article>
        </>
      ) : (
        estimate &&
        result && (
          <>
            <article className="solarSummary">
              <h2>Estimated annual production</h2>
              {panels && Number(capacity) === size && (
                <p>
                  {planned ? 'Planned' : 'Assumed'} · {panels}{' '}
                  {Number(panels) === 1 ? 'panel' : 'panels'} × {watts} W
                </p>
              )}
              <strong>{format(result.annualProduction)} kWh</strong>
              {evMonthly !== undefined && (
                <p>
                  Charging needs about {format(evMonthly * 12)} kWh a year.{' '}
                  {evMonthly > 0 &&
                    'This roof could generate ' +
                      Math.round(
                        (result.annualProduction / (evMonthly * 12)) * 100,
                      ) +
                      '% of that amount.'}{' '}
                  Charging at night may still use grid power.
                </p>
              )}
              <p>
                {estimate.request.position
                  ? 'Based on your selected location.'
                  : 'Based on your ZIP area.'}{' '}
                This is about {format(result.annualProduction / 12)} kWh per
                month on average.
              </p>
              <p>
                {locationLabel}
                <br />
                {capacity} kW · {tilt}° tilt · {direction}° azimuth
                <br />
                Fixed roof · Standard panels · 14% losses
              </p>
              <button
                className="primary"
                onClick={() => saveEstimate(estimate)}
              >
                Save solar estimate
              </button>
              <button className="secondary" onClick={() => move('system')}>
                Edit settings
              </button>
              <label className="choice">
                <input
                  type="checkbox"
                  checked={compare}
                  onChange={(e) => setCompare(e.target.checked)}
                />
                Compare with my panels
              </label>
              {compare && (
                <p>
                  Enter monthly production from your solar monitor in kWh. Leave
                  months with no reading blank.
                </p>
              )}
              <small>
                Weather and shading can change your output. A difference alone
                doesn’t diagnose a panel problem.
              </small>
            </article>
            <article>
              <h2>Monthly production</h2>
              {!compare && (
                <>
                  <div className="yearBars">
                    {result.monthlyProduction.map((n, i) => (
                      <div
                        key={i}
                        title={months[i] + ' · ' + format(n) + ' kWh'}
                      >
                        <i style={{ height: (n / maximum) * 100 + '%' }} />
                        <span>{months[i]?.slice(0, 1)}</span>
                      </div>
                    ))}
                  </div>
                  <p>
                    Highest output in{' '}
                    {
                      months[
                        result.monthlyProduction.indexOf(
                          Math.max(...result.monthlyProduction),
                        )
                      ]
                    }{' '}
                    · {format(Math.max(...result.monthlyProduction))} kWh
                  </p>
                  <button
                    aria-expanded={showMonths}
                    onClick={() => setShowMonths(!showMonths)}
                  >
                    {showMonths ? 'Hide' : 'Show'} monthly estimates
                  </button>
                </>
              )}
              {(compare || showMonths) && (
                <table className="solarMonths">
                  <caption>AC electricity in kWh</caption>
                  <thead>
                    <tr>
                      <th scope="col">Month</th>
                      <th scope="col">Estimate</th>
                      {compare && (
                        <>
                          <th scope="col">Actual</th>
                          <th scope="col">Change</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {result.monthlyProduction.map((n, i) => {
                      const reading = actual[i] ?? ''
                      const delta = Number(reading) - n
                      return (
                        <tr key={months[i]}>
                          <th scope="row">
                            <abbr title={months[i]}>
                              {months[i]?.slice(0, 3)}
                            </abbr>
                          </th>
                          <td>
                            {format(n)}
                            <span
                              className="solarBar"
                              aria-hidden="true"
                              style={{ width: (100 * n) / maximum + '%' }}
                            />
                          </td>
                          {compare && (
                            <>
                              <td>
                                <input
                                  aria-label={
                                    months[i] + ' actual production in kWh'
                                  }
                                  type="number"
                                  inputMode="decimal"
                                  min="0"
                                  step="any"
                                  value={reading}
                                  onChange={(e) =>
                                    setActual(
                                      actual.map((v, j) =>
                                        i === j ? e.target.value : v,
                                      ),
                                    )
                                  }
                                />
                              </td>
                              <td>
                                {!reading
                                  ? '—'
                                  : Number(reading) < 0
                                    ? 'Enter 0 or more'
                                    : (delta > 0 ? '+' : '') + format(delta)}
                              </td>
                            </>
                          )}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </article>
          </>
        )
      )}
    </>
  )
}
