import { chargingRates } from '../shared/contracts/profile'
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
  onSolar,
  update,
}: {
  onSolar: () => void
  rates?: typeof sampleRates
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
  const alternate = previous ?? 21
  const alternative = estimateCharging({ ...plan, start: alternate }, rates)
  const comparison =
    typeof alternative === 'string' ? 0 : alternative.selected.monthly
  const difference =
    typeof result === 'string'
      ? 0
      : Math.round(result.selected.monthly) - Math.round(comparison)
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
          <PagedPicker
            label="Charges per week"
            value={plan.weekly}
            options={Array.from({ length: 7 }, (_, i) => i + 1)}
            select={(weekly) => set({ weekly })}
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
        <details>
          <summary>Electricity rates</summary>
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
            Estimates use 52 weeks per year, constant power, and grid
            electricity only. Actual charging can slow near full. Excludes fixed
            fees, taxes and solar credits. If your bill already includes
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
                    : 'Your rates · 4–9 pm peak'}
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
                  <b>Peak · {rates.peak}¢/kWh</b>
                  <span>{result.selected.peakEnergy.toFixed(1)} kWh</span>
                </div>
                <div>
                  <b>Off-peak · {rates.regular}¢/kWh</b>
                  <span>
                    {(result.grid - result.selected.peakEnergy).toFixed(1)} kWh
                  </span>
                </div>
              </div>
              <small>Per charge · Peak hours run from 4 to 9 pm.</small>
            </div>
            <div className="evAdvice" role="status">
              {difference > 0 ? (
                <>
                  <h2>Save {money(difference)} a month</h2>
                  <p>Start at 9 pm to lower your charging cost.</p>
                </>
              ) : previous !== null ? (
                <>
                  <h2>Plan updated to 9 pm</h2>
                  <p>
                    {difference < 0
                      ? money(-difference) +
                        ' less per month than starting at ' +
                        clock(previous * 60) +
                        '. '
                      : ''}
                    Set the timer in your car or charger separately.
                  </p>
                </>
              ) : (
                <>
                  <h2>Your start time works</h2>
                  <p>
                    {plan.start === 21
                      ? 'Your charge starts at 9 pm.'
                      : difference < 0
                        ? 'Starting at 9 pm would cost ' +
                          money(-difference) +
                          ' more per month.'
                        : 'Starting at 9 pm would cost the same.'}
                  </p>
                </>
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
                  : 'Try a 9 pm start'}
                <span aria-hidden="true">→</span>
              </button>
            )}
            <table>
              <caption>
                {plan.start === alternate
                  ? 'Your schedule'
                  : 'Compare start times'}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Start</th>
                  <th scope="col">Ready by</th>
                  <th scope="col">Monthly cost</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">
                    {clock(plan.start * 60)} <span>Selected</span>
                  </th>
                  <td>{ready(plan.start)}</td>
                  <td>{money(result.selected.monthly)}</td>
                </tr>
                {plan.start !== alternate && (
                  <tr>
                    <th scope="row">{clock(alternate * 60)}</th>
                    <td>{ready(alternate)}</td>
                    <td>{money(comparison)}</td>
                  </tr>
                )}
              </tbody>
            </table>
            <small>
              Each charge draws {result.grid.toFixed(1)} kWh from the grid and
              stores {result.stored.toFixed(1)} kWh in the battery.
            </small>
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
