import { useState } from 'react'
import { Link } from 'react-router'
import type { BillReading } from '../../shared/contracts/bill'
import {
  nextSolstice,
  priceSteps,
  solarHours,
  sunMinutes,
} from '../../shared/insights/day'
import { pvwatts } from '../../shared/insights/credits'
import { pricesOn } from '../../shared/insights/home'
import { californiaTime, seasonOf } from '../../shared/insights/prices'
import { describeRoof, kilowattsOf } from '../../shared/insights/solar'
import { sunSource } from '../../shared/insights/sun'
import { billSource } from '../../shared/insights/why'
import { noteText } from '../../shared/insights/wording'
import { panel } from '../../shared/rates/assumptions'
import { touSource } from '../../shared/rates/sce'
import { editLink } from '../start/useStep'
import { Evidence, Sources } from './Evidence'
import type { useReport } from './useReport'

const clock = (minutes: number) => {
  const hour = Math.floor(minutes / 60) % 24
  const rest = String(minutes % 60).padStart(2, '0')
  return `${((hour + 11) % 12) + 1}:${rest} ${hour < 12 ? 'am' : 'pm'}`
}
const cents = (price: number) => Math.round(price * 100) + '¢'
const kilowatts = (value: number) =>
  value.toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' kW'
const dayName = (date: string) =>
  new Date(date).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  })

const now = () => {
  const { date, hour, minute } = californiaTime(new Date())
  return { date, minutes: hour * 60 + minute }
}

const width = 360
const x = (minutes: number) => (minutes / (24 * 60)) * width

/** A day at this home: when the sun shines and when electricity is cheap. */
export default function DayCycle({
  bill,
  report,
}: {
  bill: BillReading
  report: ReturnType<typeof useReport>
}) {
  const [today] = useState(now)
  const [{ date, minutes }, setMoment] = useState(today)
  const {
    center,
    production,
    planes,
    answers,
    solar,
    waiting,
    problem,
    retry,
  } = report
  const { panelEstimate } = answers
  const panels = solar ? (panelEstimate?.count ?? 0) : 0

  const steps = priceSteps(bill, date)
  const made =
    production && panels ? solarHours(date, panels, production) : undefined
  // The best hour of the year, so a winter day looks smaller than a summer one.
  const best = production
    ? Math.max(...production.typicalDays.flat()) * kilowattsOf(panels)
    : 0
  const sun = center ? sunMinutes(date, center) : undefined
  const hour = Math.min(23, Math.floor(minutes / 60))
  const step = steps.find(({ from, to }) => hour >= from && hour < to)
  const cheapest = Math.min(...steps.map(({ price }) => price ?? Infinity))
  const top = Math.max(...steps.map(({ price }) => price ?? 0))

  const price = !steps.length
    ? bill.plan === 'D'
      ? 'Your plan has the same price all day.'
      : 'We don’t have the hourly prices of your plan.'
    : step?.price === undefined
      ? step?.peak
        ? 'These are the most expensive hours.'
        : 'These hours cost less than the evening.'
      : `A kWh costs ${cents(step.price)}${
          step.peak
            ? ', the top price.'
            : step.price === cheapest
              ? ', the lowest price.'
              : '.'
        }`
  const output =
    made &&
    (made[hour]! < 0.05
      ? 'Your panels make nothing at this hour.'
      : `Your panels make about ${kilowatts(made[hour]!)}.`)
  const spoken = [clock(minutes) + '.', price, output].filter(Boolean).join(' ')

  const seasons = [
    ['Now', today.date],
    ['Summer', nextSolstice(today.date, 'summer')],
    ['Winter', nextSolstice(today.date, 'winter')],
  ] as const
  const year = Number(today.date.slice(0, 4))
  const printed = pricesOn(bill, seasonOf(Number(date.slice(5, 7))))?.printed

  // The price part moves up when there is no solar curve above it.
  const solarHeight = made ? 80 : 0
  const base = solarHeight + 66
  const height = steps.length ? base + 18 : solarHeight + 18
  return (
    <>
      <div className="moment">
        <output htmlFor="time">{clock(minutes)}</output>
        <p>
          {price} {output}
        </p>
      </div>
      <div className="day">
        <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          {sun && (
            <>
              <rect
                width={x(sun.sunrise)}
                height={height - 18}
                fill="var(--wash)"
              />
              <rect
                x={x(sun.sunset)}
                width={width - x(sun.sunset)}
                height={height - 18}
                fill="var(--wash)"
              />
              <path
                d={`M${x(sun.sunrise)} 0V${height - 18}M${x(sun.sunset)} 0V${height - 18}`}
                className="guide"
              />
            </>
          )}
          {made && (
            <>
              <path
                d={
                  `M0 ${solarHeight}` +
                  made
                    .map(
                      (value, i) =>
                        `L${x(i * 60 + 30)} ${solarHeight - (value / (best || 1)) * (solarHeight - 10)}`,
                    )
                    .join('') +
                  `L${width} ${solarHeight}Z`
                }
                fill="var(--solar)"
              />
              <text x="4" y="13">
                Solar
              </text>
            </>
          )}
          {steps.map(({ from, to, price, peak }) => {
            const tall = price === undefined ? 18 : (price / top) * 36
            return (
              <g key={from}>
                <rect
                  x={x(from * 60) + 1}
                  y={base - tall}
                  width={x((to - from) * 60) - 2}
                  height={tall}
                  fill={peak ? 'var(--orange)' : 'var(--steel)'}
                />
                <text
                  x={x((from + to) * 30)}
                  y={base - tall - 5}
                  textAnchor="middle"
                  className={peak ? 'strong' : undefined}
                >
                  {price === undefined ? (peak ? 'Top' : 'Less') : cents(price)}
                </text>
              </g>
            )
          })}
          {['12 am', '6 am', 'Noon', '6 pm', '12 am'].map((name, i) => (
            <text
              key={i}
              x={i * 90}
              y={height - 3}
              className="quietly"
              textAnchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}
            >
              {name}
            </text>
          ))}
        </svg>
        <input
          id="time"
          type="range"
          aria-label="Time of day"
          aria-valuetext={spoken}
          min={0}
          max={24 * 60 - 1}
          step={1}
          value={minutes}
          style={{ height: (100 * (height - 18)) / height + '%' }}
          onChange={(event) =>
            setMoment({ date, minutes: event.currentTarget.valueAsNumber })
          }
          onKeyDown={(event) => {
            // A minute at a time is too slow with a keyboard.
            const move = {
              ArrowLeft: -15,
              ArrowDown: -15,
              ArrowRight: 15,
              ArrowUp: 15,
            }[event.key]
            if (!move) return
            event.preventDefault()
            setMoment({
              date,
              minutes: Math.min(
                24 * 60 - 1,
                Math.max(0, Math.round((minutes + move) / 15) * 15),
              ),
            })
          }}
        />
      </div>
      <div className="dates">
        <div className="switcher" role="group" aria-label="Day to show">
          {seasons.map(([name, day]) => (
            <button
              key={name}
              type="button"
              aria-pressed={
                date === day &&
                seasons.find(([, each]) => each === day)![0] === name
              }
              onClick={() =>
                setMoment(name === 'Now' ? now() : { date: day, minutes })
              }
            >
              {name}
            </button>
          ))}
        </div>
        <input
          type="date"
          aria-label="Date"
          min={`${year}-01-01`}
          max={`${year + 1}-12-31`}
          value={date}
          onChange={(event) => {
            const picked = event.currentTarget.value
            if (event.currentTarget.validity.valid && picked)
              setMoment({ date: picked, minutes })
          }}
        />
      </div>
      <div className="basis">
        <span>
          {dayName(date)}.{' '}
          {sun
            ? `Sun from ${clock(sun.sunrise)} to ${clock(sun.sunset)}.`
            : !waiting && (
                <>
                  <Link to={editLink('address', 'today')}>Find your home</Link>{' '}
                  on the map to add the sun.
                </>
              )}{' '}
          Modeled. Your bill gives totals, not hours.
        </span>
        <Evidence about="a day at your home">
          <ul>
            {steps.length > 0 && (
              <li>
                {printed
                  ? 'Prices come from your bill.'
                  : steps[0]!.price === undefined
                    ? 'Your bill doesn’t print prices for this season, and another company sets part of them.'
                    : 'Prices come from SCE’s list, because your bill doesn’t print them for this season.'}{' '}
                {bill.discounted && noteText['before-discount']}
              </li>
            )}
            {made && (
              <li>
                Solar is a typical {dayName(date).split(' ')[1]} day for{' '}
                {panels} panels of 400 W. Clouds aren’t included.{' '}
                {planes
                  ? `Your panels’ roof: ${describeRoof(planes)}.`
                  : noteText['roof-assumed']}
                {panelEstimate?.status === 'estimated' &&
                  ' ' + noteText['panels-estimated']}
              </li>
            )}
            {sun && (
              <li>
                {report.draft.sample?.roof
                  ? 'Sunrise and sunset use central Riverside for this example.'
                  : 'Sunrise and sunset are calculated for your roof’s location.'}
              </li>
            )}
          </ul>
          <Sources
            sources={[
              ...(steps.length ? [printed ? billSource : touSource] : []),
              ...(made ? [pvwatts] : []),
              ...(made && planes ? [panel.source] : []),
              ...(sun ? [sunSource] : []),
            ]}
          />
          {(steps.length > 0 || made) && (
            <table>
              <caption>{dayName(date)}, hour by hour</caption>
              <thead>
                <tr>
                  <th scope="col">From</th>
                  {steps.length > 0 && <th scope="col">Price</th>}
                  {made && <th scope="col">Solar</th>}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 24 }, (_, each) => {
                  const found = steps.find(
                    ({ from, to }) => each >= from && each < to,
                  )
                  return (
                    <tr key={each}>
                      <th scope="row">{clock(each * 60)}</th>
                      {steps.length > 0 && (
                        <td>
                          {found?.price === undefined
                            ? 'Not on bill'
                            : cents(found.price)}
                        </td>
                      )}
                      {made && <td>{kilowatts(made[each]!)}</td>}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </Evidence>
      </div>
      {solar && waiting && (
        <p role="status" className="hint">
          Estimating what your panels make…
        </p>
      )}
      {solar && problem && (
        <p role="alert" className="hint">
          {problem}{' '}
          <button type="button" className="link" onClick={retry}>
            Try again
          </button>
        </p>
      )}
    </>
  )
}
