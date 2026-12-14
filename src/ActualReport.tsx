import RateGuide from './RateGuide'
import { billSchedules } from './timeOfUse'
import type { Home } from '../shared/contracts/bill'
import { advice, pricePairs, type Routine } from './insights'
import { useState } from 'react'
const money = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
function Bar({
  label,
  value,
  max,
  unit,
}: {
  label: string
  value: number
  max: number
  unit?: string
}) {
  return (
    <div className="insightBar">
      <div className="row">
        <span>{label}</span>
        <b>{unit ? value + ' ' + unit : money(value)}</b>
      </div>
      <div aria-hidden="true">
        <i style={{ width: (Math.abs(value) / (max || 1)) * 100 + '%' }} />
      </div>
    </div>
  )
}
export default function ActualReport({
  onEV,
  home,
  routine,
  edit,
}: {
  onEV: (rates: ReturnType<typeof billSchedules>[number]) => void
  home: Home
  routine?: Routine
  edit: (prices?: boolean) => void
}) {
  const [shift, setShift] = useState(20)
  const {
    peak,
    kwh,
    peakWindow,
    cost,
    history,
    energyRates = [],
    exports: sent,
  } = home
  const share =
    peak !== undefined && kwh > 0 && peak <= kwh
      ? Math.round((100 * peak) / kwh)
      : undefined
  const schedules = billSchedules(home)
  const seasonal = schedules[0]?.label
  const pairs = pricePairs(home)
  const [priceIndex, setPriceIndex] = useState(0)
  const pair = pairs[priceIndex] ?? pairs[0]
  const max = Math.max(kwh, sent ?? 0)
  const net = sent === undefined ? home.net : kwh - sent
  return (
    <div className="insights">
      <div className="billOverview">
        <div>
          <small>
            {cost < 0 ? 'Credit' : 'Bill total'}
            {home.due && cost > 0 ? ' · Due ' + home.due : ''}
          </small>
          <strong>{money(Math.abs(cost))}</strong>
          <span>{home.period || home.month}</span>
        </div>
        <div>
          <h2>{seasonal ? 'Start with your schedule' : 'What you can do'}</h2>
          <p>
            {seasonal &&
            schedules.every((r) => r.peak > Math.max(r.day ?? 0, r.regular)) &&
            !routine ? (
              <>
                Run laundry or the dishwasher before 4 pm.{' '}
                {home.exports
                  ? 'Charge your EV when you have extra solar power. '
                  : ''}
                Avoid 4–9 pm. After 9 pm costs less than peak hours.
              </>
            ) : (
              advice(home, routine)
            )}
          </p>
          {routine && (
            <small>
              Your {routine.device} · {routine.hours}{' '}
              {routine.hours === 1 ? 'hour' : 'hours'} a day ·{' '}
              {peakWindow
                ? routine.timing + ' during peak hours'
                : routine.timing}
            </small>
          )}
        </div>
      </div>
      <div className="billCharts">
        <div>
          <h2>Power from the grid</h2>
          {share !== undefined && (
            <div className="peakShare">
              <div>
                <svg viewBox="0 0 40 40" aria-hidden="true">
                  <circle cx="20" cy="20" r="17" />
                  <circle
                    cx="20"
                    cy="20"
                    r="17"
                    pathLength="100"
                    strokeDasharray={share + ' 100'}
                  />
                </svg>
                <b>{share}%</b>
              </div>
              <p>
                of the power you bought was used{' '}
                {peakWindow ? 'during ' + peakWindow : 'during peak hours'}.
                <br />
                <small>
                  {peak} of {kwh} kWh
                </small>
              </p>
            </div>
          )}
          <Bar label="Bought" value={kwh} max={max} unit="kWh" />
          {sent !== undefined && (
            <Bar label="Sent back" value={sent} max={max} unit="kWh" />
          )}
          {net !== undefined && (
            <p>
              You {net < 0 ? 'sent back' : 'bought'}{' '}
              {Number(Math.abs(net).toFixed(2))} kWh more than you{' '}
              {net < 0 ? 'bought' : 'sent back'}.
            </p>
          )}
          {home.generation !== undefined && (
            <p>Your panels generated {home.generation} kWh.</p>
          )}
          {seasonal && sent !== undefined && sent > 0 && cost > 0 && (
            <div className="daylightTip">
              <b>Why you still owe money</b>
              <p>
                You can send back power at a lower price than you pay later.
                Your bill also includes charges that solar credits may not
                cover.
              </p>
              <p>
                Sending power back is different from producing it. Solar you use
                at home never reaches the grid.
              </p>
            </div>
          )}
        </div>
        {seasonal ? (
          <RateGuide home={home} options={schedules} onEV={onEV} />
        ) : (
          <div>
            <h2>
              {pairs.length
                ? 'What does 10 kWh cost?'
                : 'Your electricity plan'}
            </h2>
            {pair ? (
              <>
                {pairs.length > 1 && (
                  <select
                    aria-label="Compare prices by season and time"
                    value={priceIndex}
                    onChange={(e) => setPriceIndex(Number(e.target.value))}
                  >
                    {pairs.map((p, i) => (
                      <option key={i} value={i}>
                        {p.season} · {p.period} vs. off-peak
                      </option>
                    ))}
                  </select>
                )}
                <div className="pricePair">
                  <Bar
                    label={pair.period + ' · ' + pair.season}
                    value={10 * pair.high}
                    max={10 * Math.max(pair.high, pair.low)}
                  />
                  <Bar
                    label="Off-peak"
                    value={10 * pair.low}
                    max={10 * Math.max(pair.high, pair.low)}
                  />
                  <b>
                    {pair.high > pair.low
                      ? money((pair.high - pair.low) * 10) + ' less off-peak'
                      : pair.high === pair.low
                        ? 'Same price for both'
                        : pair.period + ' costs less'}
                  </b>
                </div>
                <small>
                  Same amount of power, different hours. Before fees and
                  credits.
                </small>
                {peak !== undefined &&
                  peak > 0 &&
                  pairs.length === 1 &&
                  pair.high > pair.low &&
                  home.peakPrice !== undefined && (
                    <details>
                      <summary>Estimate savings</summary>
                      <label>
                        Move {shift}% of peak use to off-peak hours
                        <input
                          type="range"
                          value={shift}
                          step="5"
                          onChange={(e) => setShift(Number(e.target.value))}
                        />
                      </label>
                      About{' '}
                      {money((peak * shift * (pair.high - pair.low)) / 100)}{' '}
                      less on this bill.
                    </details>
                  )}
              </>
            ) : (
              <>
                <p>
                  {home.rate || 'No plan name on file'}
                  {peakWindow && ' · Peak hours ' + peakWindow}
                </p>
                <p>We need both peak and off-peak prices to compare costs.</p>
                <button onClick={() => edit(true)}>Add prices →</button>
              </>
            )}
          </div>
        )}
      </div>
      <details>
        <summary>Bill details and rates</summary>
        <p>
          {home.address || home.zip} · {home.rate || home.provider}
        </p>
        {energyRates.map((r, i) => (
          <div className="row" key={i}>
            <span>
              {r.season} · {r.period}
            </span>
            <b>{((r.delivery + r.generation) * 100).toFixed(2)}¢/kWh</b>
          </div>
        ))}
        {home.periods?.map((r, i) => (
          <p key={i}>
            {r.label} · Bought {r.imports} kWh · Sent back {r.exports} kWh
          </p>
        ))}
        <button onClick={() => edit()}>Edit details</button>
      </details>
      {history.length > 0 && (
        <details>
          <summary>Monthly use</summary>
          <p>
            Power bought minus power sent back. A negative number means you sent
            back more than you bought.
          </p>
          {history.map((r) => (
            <Bar
              key={r.month}
              label={r.month}
              value={r.kwh}
              max={Math.max(...history.map((row) => Math.abs(row.kwh)))}
              unit="kWh"
            />
          ))}
        </details>
      )}
    </div>
  )
}
