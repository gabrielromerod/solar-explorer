import type { Home } from '../shared/contracts/bill'
import {
  chargingRates,
  type ChargingRates,
  type SavedSolar,
} from '../shared/contracts/profile'
import PagedPicker from './PagedPicker'
import { useRef, useState } from 'react'
import {
  defaults,
  estimateCharging,
  sampleRates,
  levels,
  makes,
  vehicles,
  vehicleDetails,
} from './charging.ts'

function clock(minutes: number) {
  const hour = Math.floor(minutes / 60) % 24
  return (
    (hour % 12 || 12) +
    (minutes % 60 ? ':' + String(minutes % 60).padStart(2, '0') : '') +
    (hour < 12 ? ' am' : ' pm')
  )
}
function money(cents: number) {
  return '$' + (cents / 100).toFixed(2)
}
type Plan = typeof defaults
export default function EVPlan({
  plan,
  rates = sampleRates,
  schedules,
  solar,
  bill,
  save,
  onSolar,
  update,
}: {
  onSolar: () => void
  rates?: ChargingRates
  schedules: ChargingRates[]
  solar?: SavedSolar
  bill?: Home
  save: () => void
  plan: Plan
  update: (next: Plan) => void
}) {
  const batteryInput = useRef<HTMLInputElement>(null)
  const [previous, setPrevious] = useState<number | null>(null)
  function set(changes: Partial<Plan>) {
    setPrevious(null)
    update({ ...plan, ...changes })
  }
  const result = estimateCharging(plan, rates)
  const [rateError, setRateError] = useState(false)
  const custom = plan.make === 'Other'
  const models = [
    ...new Set(vehicles(plan.make).map((car) => car.model)),
  ].sort()
  const years = [
    ...new Set(vehicles(plan.make, plan.model).flatMap((car) => car.years)),
  ].sort((a, b) => b - a)
  const versions = vehicles(plan.make, plan.model, plan.year)
  const details = vehicleDetails(plan)
  function choose(make: string, model: string, year?: number) {
    const options = vehicles(make, model)
    const selectedYear =
      year ?? Math.max(...options.flatMap((car) => car.years))
    const car = options.find((car) => car.years.includes(selectedYear))
    set({
      make,
      model,
      year: selectedYear,
      version: car?.version ?? '',
      batteryOverride: null,
    })
  }
  const error = typeof result === 'string' ? result : null
  const invalidRange = plan.from >= plan.to
  const invalidBattery = !(
    Number(details.battery) > 0 && Number(details.battery) <= 300
  )
  const invalidSchedule = !!error && !invalidRange && !invalidBattery
  const morning =
    typeof result !== 'string' &&
    result.morning.monthly <= result.night.monthly &&
    (!!solar || rates.day !== undefined)
  const recommended = morning ? 8 : 21
  const alternate = previous ?? recommended
  const comparison = typeof result === 'string' ? 0 : estimateAt(alternate)
  function estimateAt(hour: number) {
    const other = estimateCharging({ ...plan, start: hour }, rates)
    return typeof other === 'string' ? 0 : other.selected.monthly
  }
  const difference =
    typeof result === 'string'
      ? 0
      : Math.round(result.selected.monthly) - Math.round(comparison)
  const selectedRate = schedules.findIndex(
    (s) =>
      s.label === rates.label &&
      s.day === rates.day &&
      s.peak === rates.peak &&
      s.regular === rates.regular,
  )
  const monthly = plan.monthly !== undefined
  const monthIndex = bill ? Number(bill.month.slice(-2)) - 1 : 0
  const production = solar?.production.monthlyProduction[monthIndex]
  const monthLabel = new Date(2000, monthIndex, 1).toLocaleString('en-US', {
    month: 'long',
  })
  function ready(hour: number) {
    if (typeof result === 'string') return ''
    const end = hour * 60 + Math.round(result.duration * 60)
    const days = Math.floor(end / 1440)
    return (
      clock(end) +
      (days === 1 ? ' next day' : days > 1 ? ' (+' + days + ' days)' : '')
    )
  }
  return (
    <>
      <div className="evTitle">
        <div>
          <h1>EV charging at home</h1>
        </div>
        {typeof result !== 'string' && (
          <a className="evJump" href="#ev-cost">
            {money(result.selected.monthly)} / month ↓
          </a>
        )}
        <button
          onClick={() => {
            setPrevious(null)
            setRateError(false)
            update(defaults)
          }}
        >
          <span aria-hidden="true">↺</span> Reset
        </button>
      </div>
      <article className="evSettings" id="ev-settings" tabIndex={-1}>
        <h2>
          <span aria-hidden="true">01</span>Your vehicle
        </h2>
        <div className="evFields">
          <PagedPicker
            label="Make"
            value={plan.make}
            options={[...makes, 'Other']}
            searchable
            select={(make) => {
              if (make === 'Other')
                set({ make, model: '', version: '', batteryOverride: null })
              else
                choose(
                  make,
                  vehicles(make)
                    .map((c) => c.model)
                    .sort()[0]!,
                )
            }}
          />
          {custom ? (
            <label>
              Make and model (optional)
              <input
                value={plan.model}
                maxLength={100}
                placeholder="Your car"
                onChange={(e) => set({ model: e.target.value })}
              />
            </label>
          ) : (
            <>
              <PagedPicker
                label="Model"
                value={plan.model}
                options={models}
                searchable
                select={(model) => choose(plan.make, model)}
              />
              <PagedPicker
                label="Year"
                value={plan.year}
                options={years}
                select={(year) => choose(plan.make, plan.model, year)}
              />
              {versions.length > 1 && (
                <PagedPicker
                  label="Version"
                  value={plan.version}
                  options={versions.map((car) => car.version)}
                  display={(version) => version || 'Standard'}
                  select={(version) => set({ version, batteryOverride: null })}
                />
              )}
            </>
          )}
        </div>
        {details.estimated && (
          <small>
            {custom
              ? 'Using a sample battery size.'
              : 'Battery size is estimated for this car.'}{' '}
          </small>
        )}
        <fieldset className="evLevels">
          <legend>
            <span aria-hidden="true">02</span>Home charging
          </legend>
          {levels.map((level) => (
            <label key={level.name}>
              <input
                type="radio"
                name="level"
                checked={plan.level.name === level.name}
                onChange={() => set({ level })}
              />
              <svg
                aria-hidden="true"
                viewBox="0 0 32 32"

                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {level.name === 'Level 1' ? (
                  <path d="M10 4v8m10-8v8M6 12h18v3a9 9 0 0 1-18 0zM15 24v4" />
                ) : (
                  <path d="M4 28h18M7 28V6q0-2 2-2h8q2 0 2 2v22M19 15h2q2 0 2 2v4a3 3 0 0 0 6 0V11l-4-4M14 9l-4 6h6l-4 6" />
                )}
              </svg>
              <span>
                <b>{level.name}</b>
                <small>{level.description}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="evFields">
          <label>
            Count charges by
            <select
              value={monthly ? 'month' : 'week'}
              onChange={(e) =>
                set(
                  e.target.value === 'month'
                    ? {
                        weekly: undefined,
                        monthly: Math.min(4, plan.weekly ?? 1),
                      }
                    : { weekly: plan.monthly ?? 1, monthly: undefined },
                )
              }
            >
              <option value="week">Week</option>
              <option value="month">Month</option>
            </select>
          </label>
          <PagedPicker
            label={monthly ? 'Charges per month' : 'Charges per week'}
            value={plan.monthly ?? plan.weekly ?? 1}
            options={Array.from({ length: monthly ? 4 : 7 }, (_, i) => i + 1)}
            select={(value) =>
              set(monthly ? { monthly: value } : { weekly: value })
            }
            errorId={invalidSchedule ? 'ev-error' : undefined}
          />
          <PagedPicker
            label="Start charging at"
            value={plan.start}
            options={Array.from({ length: 24 }, (_, hour) => hour)}
            display={(hour) => clock(hour * 60)}
            select={(start) => set({ start })}
          />
        </div>
        {invalidSchedule && (
          <div className="evError" id="ev-error" role="alert">
            {error}
          </div>
        )}
        <h2>
          <span aria-hidden="true">03</span>Battery range
        </h2>
        <div className="evFields evRange">
          {(['from', 'to'] as const).map((k) => (
            <label key={k}>
              {k === 'from' ? 'Start at' : 'Charge to'} <b>{plan[k]}%</b>
              <input
                type="range"
                min="0"
                max="100"
                aria-invalid={invalidRange}
                aria-describedby={invalidRange ? 'ev-range-error' : undefined}
                value={plan[k]}
                aria-valuetext={plan[k] + '%'}
                onChange={(e) => set({ [k]: e.target.valueAsNumber })}
              />
            </label>
          ))}
        </div>
        {invalidRange && (
          <div className="evError" id="ev-range-error" role="alert">
            The starting charge must be lower than the target. Adjust a slider
            or choose a preset.
          </div>
        )}
        <div className="evPresets">
          {[
            [20, 80],
            [30, 90],
            [10, 100],
          ].map(([from, to]) => (
            <button
              key={from}
              onClick={() => set({ from: from!, to: to! })}
              aria-pressed={plan.from === from && plan.to === to}
            >
              {from}% → {to}%
            </button>
          ))}
        </div>
        {schedules.length > 0 && (
          <label className="billSchedule">
            Prices from {bill?.month} · {bill?.rate}
            <select
              value={selectedRate}
              onChange={(e) =>
                set({ rates: schedules[Number(e.target.value)] })
              }
            >
              {selectedRate === -1 && (
                <option value="-1">Saved or custom prices</option>
              )}
              {schedules.map((s, i) => (
                <option value={i} key={i}>
                  {s.label ?? 'Bill prices'}
                </option>
              ))}
            </select>
          </label>
        )}
        <details>
          <summary>Electricity rates</summary>
          {rates.day !== undefined && (
            <p>
              Applying two custom prices replaces the seasonal schedule. Use the
              bill menu to restore it.
            </p>
          )}
          <form
            key={rates.peak + '-' + rates.regular}
            onSubmit={(e) => {
              e.preventDefault()
              const data = new FormData(e.currentTarget)
              const input = chargingRates.safeParse({
                peak: Number(data.get('peak')),
                regular: Number(data.get('regular')),
              })
              if (!input.success) {
                setRateError(true)
                return
              }
              setRateError(false)
              set({ rates: input.data })
              e.currentTarget.closest('details')?.removeAttribute('open')
            }}
          >
            <div className="evFields">
              <label>
                4–9 pm (¢/kWh)
                <input
                  type="number"
                  required
                  name="peak"
                  step="any"
                  min="0"
                  defaultValue={rates.peak}
                />
              </label>
              <label>
                Other hours (¢/kWh)
                <input
                  type="number"
                  required
                  name="regular"
                  step="any"
                  min="0"
                  defaultValue={rates.regular}
                />
              </label>
            </div>
            {rateError && <div role="alert">Enter prices of zero or more.</div>}
            <button className="secondary">Apply rates</button>
          </form>
        </details>
        <details>
          <summary>Advanced settings</summary>
          <small>
            {plan.level.name} assumes {plan.level.kw} kW. Actual speed depends
            on your car and outlet.
          </small>
          <div className="evFields">
            <label>
              Usable battery (kWh)
              <input
                type="number"
                ref={batteryInput}
                min="0.1"
                max="300"
                step="any"
                inputMode="decimal"
                value={details.battery}
                aria-invalid={invalidBattery}
                aria-describedby={invalidBattery ? 'ev-size-error' : undefined}
                onChange={(e) => set({ batteryOverride: e.target.value })}
              />
            </label>
            {plan.batteryOverride !== null && (
              <button
                className="link"
                onClick={() => {
                  set({ batteryOverride: null })
                  batteryInput.current?.focus()
                }}
              >
                Restore battery size
              </button>
            )}
          </div>
          {invalidBattery && (
            <div id="ev-size-error" className="evError" role="alert">
              Enter more than 0 and up to 300 kWh, or restore the battery size.
            </div>
          )}
          <label>
            Charging efficiency · {plan.efficiency}%
            <input
              type="range"
              min="60"
              max="100"
              value={plan.efficiency}
              aria-valuetext={plan.efficiency + '%'}
              onChange={(e) => set({ efficiency: e.target.valueAsNumber })}
            />
          </label>
          <small>
            Weekly plans use 52 weeks per year. Costs assume constant power and
            grid electricity only. Actual charging can slow near full. Excludes
            fixed fees, taxes and solar credits. If your bill already includes
            charging, don’t add this cost twice.
          </small>
        </details>

        <a className="evJump" href="#ev-cost">
          {typeof result === 'string'
            ? 'Check estimate'
            : 'See estimate · ' +
              money(result.selected.monthly) +
              ' / month'}{' '}
          ↓
        </a>
      </article>
      <article className="evEstimate" id="ev-cost" tabIndex={-1}>
        {typeof result === 'string' ? (
          <div className="evProblem">
            <h2>Estimate paused</h2>
            <p>{result}</p>
            <a href="#ev-settings">Review charging details</a>
          </div>
        ) : (
          <>
            <div className="evTotal">
              <div className="row">
                <h2>Estimated charging cost</h2>
                <span>
                  {rates === sampleRates
                    ? 'Sample rates · 4–9 pm peak'
                    : (rates.label ?? 'Your rates') + ' · 4–9 pm peak'}
                </span>
              </div>
              <output aria-live="polite" aria-atomic="true">
                <strong>{money(result.selected.monthly)}</strong> / month
              </output>
              <div>
                {Number(result.monthlyGrid.toFixed(1))} kWh per month ·{' '}
                {Math.floor(Math.round(result.duration * 60) / 60)} hr{' '}
                {Math.round(result.duration * 60) % 60} min per charge
              </div>
              <svg
                className="evSplit"
                viewBox="0 0 100 10"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <rect width="100" height="10" fill="currentColor" />
                <rect
                  width={(100 * result.selected.peakEnergy) / result.grid}
                  height="10"
                  fill="currentColor"
                  className="evPeak"
                />
                {result.selected.peakEnergy > 0 &&
                  result.selected.peakEnergy < result.grid && (
                    <line
                      x1={(100 * result.selected.peakEnergy) / result.grid}
                      x2={(100 * result.selected.peakEnergy) / result.grid}
                      y1="0"
                      y2="10"
                      stroke="var(--charcoal)"
                      strokeWidth=".8"
                    />
                  )}
              </svg>
              <div className="evLegend">
                <div>
                  <b>Peak · {Number(rates.peak.toFixed(2))}¢/kWh</b>
                  <span>{result.selected.peakEnergy.toFixed(1)} kWh</span>
                </div>
                {rates.day !== undefined && (
                  <div>
                    <b>8 am–4 pm · {Number(rates.day.toFixed(2))}¢/kWh</b>
                    <span>{result.selected.daylightEnergy.toFixed(1)} kWh</span>
                  </div>
                )}
                <div>
                  <b>
                    {rates.day !== undefined ? '9 pm–8 am' : 'Off-peak'} ·{' '}
                    {Number(rates.regular.toFixed(2))}¢/kWh
                  </b>
                  <span>
                    {(rates.day !== undefined
                      ? result.selected.nightEnergy
                      : result.grid - result.selected.peakEnergy
                    ).toFixed(1)}{' '}
                    kWh
                  </span>
                </div>
              </div>
              <small>
                Grid energy only ·{' '}
                {money(result.selected.monthly / result.sessions)} per charge.
                Before credits, taxes and fees.
              </small>
            </div>
            <div className="evAdvice" role="status">
              {previous !== null ? (
                <>
                  <h2>Start time changed to {clock(plan.start * 60)}</h2>
                  <p>Set the timer in your car or charger too.</p>
                </>
              ) : difference > 0 ? (
                <>
                  <h2>Save about {money(difference)} a month</h2>
                  <p>
                    Start at {clock(recommended * 60)} instead of{' '}
                    {clock(plan.start * 60)} at these prices.
                  </p>
                </>
              ) : (
                <>
                  <h2>Your start time works</h2>
                  <p>Compare other hours below.</p>
                </>
              )}
              {solar && (
                <p>
                  {rates.label === 'Winter'
                    ? 'Winter daylight is shorter. '
                    : ''}
                  {result.duration <= 8
                    ? 'Start by ' +
                      clock(Math.floor(16 * 60 - result.duration * 60)) +
                      ' to finish by 4 pm. '
                    : 'Split long charges to avoid 4–9 pm. '}
                  Use spare solar power when it’s available.
                </p>
              )}
            </div>
            {(difference > 0 || previous !== null) && (
              <button
                className="primary"
                onClick={() => {
                  setPrevious(previous === null ? plan.start : null)
                  update({ ...plan, start: alternate })
                }}
              >
                {previous !== null
                  ? 'Undo · Back to ' + clock(previous * 60)
                  : 'Try starting at ' + clock(recommended * 60)}
                <span aria-hidden="true">→</span>
              </button>
            )}
            <table>
              <caption>Compare start times</caption>
              <thead>
                <tr>
                  <th scope="col">Start</th>
                  <th scope="col">Ready by</th>
                  <th scope="col">Monthly cost</th>
                </tr>
              </thead>
              <tbody>
                {[...new Set([plan.start, 8, 18, 21])].map((hour) => (
                  <tr key={hour}>
                    <th scope="row">
                      {clock(hour * 60)}{' '}
                      {plan.start === hour && <span>Selected</span>}
                    </th>
                    <td>{ready(hour)}</td>
                    <td>{money(estimateAt(hour))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <small>
              Each charge uses {result.grid.toFixed(1)} kWh to store{' '}
              {result.stored.toFixed(1)} kWh in the battery.
            </small>
            {production !== undefined && (
              <div className="solarComparison">
                <h2>How much could solar cover?</h2>
                <p>
                  Your saved PVWatts estimate for {monthLabel} is{' '}
                  {Math.round(production).toLocaleString('en-US')} kWh. Your car
                  needs {result.monthlyGrid.toFixed(1)} kWh a month.
                  {production > 0 &&
                    ' That’s about ' +
                      Math.round((result.monthlyGrid / production) * 100) +
                      '% of that estimated output.'}
                </p>
                <small>
                  Only surplus power while plugged in can replace grid
                  purchases. Using it can reduce export credits. Monthly totals
                  can’t tell us your exact savings.
                </small>
              </div>
            )}
            <button className="primary" onClick={save}>
              Save EV plan
            </button>
            <button className="secondary" onClick={onSolar}>
              Could rooftop solar cover my charging?
            </button>
            <a className="evJump" href="#ev-settings">
              Edit charging details ↑
            </a>
          </>
        )}
      </article>
    </>
  )
}
