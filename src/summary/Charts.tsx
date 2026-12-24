import type { ReactNode } from 'react'
import type { BillReading } from '../../shared/contracts/bill'
import {
  monthRows,
  priceLines,
  runs,
  type PriceLine,
} from '../../shared/insights/history'
import { cents, dollars } from '../../shared/insights/wording'
import { fullMonth, monthText } from '../bill/describe'
import { Evidence } from './Evidence'

type Bar = {
  label: string
  value: number
  display: string
  highlight?: boolean
}

/** Labeled bars that share one scale. The numbers are part of the text. */
export function Bars({
  rows,
  max = Math.max(...rows.map(({ value }) => value), Number.EPSILON),
}: {
  rows: Bar[]
  /** What a full bar means. Shares of a whole use 1. */
  max?: number
}) {
  return (
    <dl className="bars">
      {rows.map(({ label, value, display, highlight }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{display}</dd>
          <svg
            viewBox="0 0 100 1"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <rect
              width={Math.max(0, (100 * value) / max)}
              height="1"
              fill={highlight ? 'var(--orange)' : 'var(--steel)'}
            />
          </svg>
        </div>
      ))}
    </dl>
  )
}

/** Changes in dollars, to the right of zero when they added to the bill. */
export function Changes({
  rows,
}: {
  rows: { label: string; value: number }[]
}) {
  const max = Math.max(...rows.map(({ value }) => Math.abs(value)), 0.01)
  return (
    <dl className="bars">
      {rows.map(({ label, value }) => {
        const size = (Math.abs(value) / max) * 50
        return (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {Math.round(value) === 0
                ? 'No change'
                : (value < 0 ? '−' : '+') + dollars(value)}
            </dd>
            <svg
              viewBox="0 0 100 1"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <rect
                x={value < 0 ? 50 - size : 50}
                width={size}
                height="1"
                fill={value < 0 ? 'var(--steel)' : 'var(--orange)'}
              />
              <path d="M50 0V1" className="zero" />
            </svg>
          </div>
        )
      })}
    </dl>
  )
}

/** One bar that splits a whole in two. */
export function Split({
  parts,
}: {
  parts: [label: string, value: number, display: string][]
}) {
  const total = parts.reduce((sum, [, value]) => sum + value, 0)
  return (
    <div className="split">
      <svg viewBox="0 0 100 1" preserveAspectRatio="none" aria-hidden="true">
        {parts.map(([label, value], i) => {
          const size = (100 * value) / total
          const before = parts.slice(0, i)
          const start =
            (100 * before.reduce((sum, [, each]) => sum + each, 0)) / total
          return (
            <rect
              key={label}
              x={start}
              width={Math.max(0, size - (i < parts.length - 1 ? 0.6 : 0))}
              height="1"
              fill={i === 0 ? 'var(--solar)' : 'var(--steel)'}
            />
          )
        })}
      </svg>
      <dl>
        {parts.map(([label, value, display], i) => (
          <div key={label} className={i === 0 ? 'sun' : undefined}>
            <dt>{label}</dt>
            <dd>
              {display} <small>{Math.round((100 * value) / total)}%</small>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/** What a month costs each year. Only this year is known. */
export function Outlook({
  years,
}: {
  years: { year: number; cost: number }[]
}) {
  const top = Math.max(...years.map(({ cost }) => cost))
  const at = years.map(({ year, cost }, i) => ({
    year,
    cost,
    x: 30 + i * 100,
    y: 96 - (cost / top) * 68,
  }))
  return (
    <svg
      className="plot"
      viewBox="0 0 360 122"
      role="img"
      aria-label={
        'Estimated monthly cost. ' +
        years.map(({ year, cost }) => `${year}: ${dollars(cost)}`).join(', ')
      }
    >
      <path d="M0 96H360" className="axis" />
      <path
        d={'M' + at.map(({ x, y }) => `${x} ${y}`).join('L')}
        className="line"
        stroke="var(--orange)"
        strokeDasharray="6 5"
      />
      {at.map(({ year, cost, x, y }, i) => (
        <g key={year}>
          <circle
            cx={x}
            cy={y}
            r="5"
            fill={i === 0 ? 'var(--orange)' : 'var(--page)'}
            stroke="var(--orange)"
            strokeWidth="2.5"
          />
          <text x={x} y={y - 11} textAnchor="middle" className="strong">
            {dollars(cost)}
          </text>
          <text x={x} y="114" textAnchor="middle" className="quietly">
            {year}
          </text>
        </g>
      ))}
    </svg>
  )
}

/** Month names under a chart, as many as there is room for. */
function MonthAxis({
  months,
  y,
  x,
}: {
  months: string[]
  y: number
  x: (at: number) => number
}) {
  const every = Math.ceil(months.length / 6)
  return months.map(
    (month, i) =>
      i % every === 0 && (
        <text
          key={month}
          x={x(i)}
          y={y}
          textAnchor="middle"
          className="quietly"
        >
          {monthText(month, { month: 'short' })}
          {(i === 0 || month.endsWith('-01')) && ' ’' + month.slice(2, 4)}
        </text>
      ),
  )
}

const missing = 'Not on bill'

/** Use, cost and timing on one month axis, so a cause shows beside its effect. */
export function BillHistory({ bills }: { bills: BillReading[] }) {
  const rows = monthRows(bills)
  const slot = 360 / rows.length
  const x = (at: number) => slot * (at + 0.5)
  const charts = [
    {
      name: 'Bought from SCE',
      values: rows.map(({ bought }) => bought),
      show: (value: number) =>
        Math.round(value).toLocaleString('en-US') + ' kWh',
      color: 'var(--steel)',
    },
    {
      name: 'Electricity cost',
      values: rows.map(({ cost }) => cost),
      show: (value: number) => (value < 0 ? '−' : '') + dollars(value),
      color: 'var(--ink)',
    },
    {
      name: 'Used in the evening price',
      values: rows.map(({ eveningShare }) => eveningShare),
      show: (value: number) => Math.round(value * 100) + '%',
      color: 'var(--orange)',
    },
  ]
  const gaps = rows.some(({ added }) => !added)
  return (
    <>
      {charts.map(({ name, values, show, color }, chart) => {
        const known = values.filter((value) => value !== undefined)
        const [low, high] = [Math.min(0, ...known), Math.max(...known, 0.01)]
        const y = (value: number) => 34 - ((value - low) / (high - low)) * 28
        const latest = known.at(-1)
        const last = chart === charts.length - 1
        return (
          <figure key={name} className="small">
            <figcaption>
              {name}
              <b>{latest === undefined ? missing : show(latest)}</b>
            </figcaption>
            <svg
              className="plot"
              viewBox={`0 0 360 ${last ? 54 : 38}`}
              role="img"
              aria-label={
                name +
                '. ' +
                rows
                  .map(({ month, added }, i) => {
                    const value = values[i]
                    return (
                      fullMonth(month) +
                      ': ' +
                      (value === undefined
                        ? added
                          ? missing
                          : 'No bill'
                        : show(value))
                    )
                  })
                  .join(', ')
              }
            >
              {rows.map(
                ({ month, added }, i) =>
                  !added && (
                    <g key={month}>
                      <rect
                        x={slot * i}
                        width={slot}
                        height="36"
                        fill="var(--wash)"
                      />
                      {slot >= 44 && (
                        <text
                          x={x(i)}
                          y="23"
                          textAnchor="middle"
                          className="quietly"
                        >
                          No bill
                        </text>
                      )}
                    </g>
                  ),
              )}
              <path d={`M0 ${y(0)}H360`} className="axis" />
              {runs(values).map((run) => (
                <path
                  key={run[0]!.at}
                  d={
                    'M' +
                    run.map(({ at, value }) => `${x(at)} ${y(value)}`).join('L')
                  }
                  className="line"
                  stroke={color}
                />
              ))}
              {values.map(
                (value, i) =>
                  value !== undefined && (
                    <circle
                      key={rows[i]!.month}
                      cx={x(i)}
                      cy={y(value)}
                      r="4"
                      fill={color}
                    />
                  ),
              )}
              {last && (
                <MonthAxis
                  months={rows.map(({ month }) => month)}
                  y={50}
                  x={x}
                />
              )}
            </svg>
          </figure>
        )
      })}
      <p className="basis">
        {rows.length === 1
          ? 'Add next month’s bill to see what changes. '
          : gaps
            ? 'Gray months have no bill. '
            : ''}
        <Evidence about="your bill history">
          <p>
            Cost is the electricity charges for the month, not the total owed. A
            value the bill doesn’t print is left out.
          </p>
          <table>
            <caption>Every month since your first bill</caption>
            <thead>
              <tr>
                <th scope="col">Month</th>
                {charts.map(({ name }) => (
                  <th scope="col" key={name}>
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ month, added }, i) => (
                <tr key={month}>
                  <th scope="row">{fullMonth(month)}</th>
                  {added ? (
                    charts.map(({ name, values, show }) => {
                      const value = values[i]
                      return (
                        <td key={name}>
                          {value === undefined ? missing : show(value)}
                        </td>
                      )
                    })
                  ) : (
                    <td colSpan={3}>No bill</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </Evidence>
      </p>
    </>
  )
}

/** The highest price of a season has another name on SCE's winter bills. */
const isPeak = ({ season, period }: PriceLine) =>
  period === 'on-peak' || (season === 'winter' && period === 'mid-peak')

function nameOf(line: PriceLine) {
  const names = {
    'mid-peak': 'weekend',
    'off-peak': line.season === 'summer' ? 'other' : 'night',
    'super-off-peak': 'day',
  } as const
  return (
    (line.season === 'summer' ? 'Summer ' : 'Winter ') +
    (isPeak(line) ? 'peak' : names[line.period as keyof typeof names])
  )
}

/** Moves labels apart that would cover each other. */
function apart(labels: { y: number; line: PriceLine }[], gap: number) {
  const sorted = labels.toSorted((a, b) => a.y - b.y)
  let last = -Infinity
  return sorted.map(({ y, line }) => {
    last = Math.max(y, last + gap)
    return { y: last, line }
  })
}

/** Printed prices over time, to tell a price change from a change of habits. */
export function PriceHistory({
  bills,
  average,
}: {
  bills: BillReading[]
  /** What SCE's average price did, in one sentence. */
  average: ReactNode
}) {
  const { months, lines } = priceLines(bills)
  if (bills.length < 2 || !lines.length)
    return (
      <>
        <p>
          {bills.length < 2
            ? 'Two bills show whether SCE raised your price or you changed when you use power.'
            : 'These bills don’t print a price for each time of day.'}
        </p>
        {average}
      </>
    )
  const right = 250
  const slot = right / months.length
  const x = (at: number) => slot * (at + 0.5)
  const all = lines.flatMap(({ prices }) =>
    prices.filter((price) => price !== undefined),
  )
  const [low, high] = [Math.min(...all) * 0.9, Math.max(...all)]
  const y = (price: number) => 90 - ((price - low) / (high - low || 1)) * 80
  const color = (line: PriceLine) =>
    isPeak(line) ? 'var(--orange)' : 'var(--steel)'
  const latest = (line: PriceLine) =>
    line.prices.findLast((price) => price !== undefined)!
  const labels = apart(
    lines.map((line) => ({ line, y: y(latest(line)) })),
    14,
  )
  return (
    <>
      <svg
        className="plot"
        viewBox="0 0 360 114"
        role="img"
        aria-label={
          'Printed price per kWh, first and latest bill. ' +
          lines
            .map(
              (line) =>
                `${nameOf(line)}: ${cents(line.prices.find((price) => price !== undefined)!)} to ${cents(latest(line))}`,
            )
            .join(', ')
        }
      >
        <path d={`M0 94H${right}`} className="axis" />
        {lines.map((line) => (
          <g key={nameOf(line)}>
            {runs(line.prices).map((run) => (
              <path
                key={run[0]!.at}
                d={
                  'M' +
                  run.map(({ at, value }) => `${x(at)} ${y(value)}`).join('L')
                }
                className="line"
                stroke={color(line)}
              />
            ))}
            {line.prices.map(
              (price, i) =>
                price !== undefined && (
                  <circle
                    key={months[i]}
                    cx={x(i)}
                    cy={y(price)}
                    r="3.5"
                    fill={color(line)}
                  />
                ),
            )}
          </g>
        ))}
        {labels.map(({ y: beside, line }) => {
          const last = line.prices.findLastIndex((price) => price !== undefined)
          return (
            <g key={nameOf(line)}>
              <path
                d={`M${x(last) + 5} ${y(latest(line))}L${right} ${beside}`}
                className="guide"
              />
              <text x={right + 4} y={beside + 4}>
                {nameOf(line)}
              </text>
            </g>
          )
        })}
        <MonthAxis months={months} y={108} x={x} />
      </svg>
      <p className="basis">
        <span>Printed on your bills, per kWh.</span>
        <Evidence about="your prices over time">
          <p>
            Each point is delivery plus generation as printed on that bill.
            Summer and winter have their own lines. A missing month or price
            leaves a gap.
          </p>
          <table>
            <caption>Price per kWh</caption>
            <thead>
              <tr>
                <th scope="col">Period</th>
                {months.map((month) => (
                  <th scope="col" key={month}>
                    {monthText(month, { month: 'short', year: '2-digit' })}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={nameOf(line)}>
                  <th scope="row">{nameOf(line)}</th>
                  {line.prices.map((price, i) => (
                    <td key={months[i]}>
                      {price === undefined ? '—' : cents(price)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Evidence>
      </p>
      <div>{average}</div>
    </>
  )
}

/** Net electricity by month, as printed on a net metering bill. */
export function NetByMonth({ history }: { history: BillReading['history'] }) {
  const max = Math.max(1, ...history.map(({ net }) => Math.abs(net)))
  const slot = 360 / history.length
  const x = (at: number) => slot * (at + 0.5)
  return (
    <>
      <svg
        className="plot"
        viewBox="0 0 360 112"
        role="img"
        aria-label={
          'Bought minus sent, in kWh. ' +
          history
            .map(({ month, net }) => `${fullMonth(month)}: ${Math.round(net)}`)
            .join(', ')
        }
      >
        {history.map(({ month, net }, i) => {
          const tall = (Math.abs(net) / max) * 44
          return (
            <rect
              key={month}
              x={slot * i + 2}
              width={slot - 4}
              y={net > 0 ? 46 - tall : 46}
              height={tall}
              fill={net > 0 ? 'var(--orange)' : 'var(--steel)'}
            />
          )
        })}
        <path d="M0 46H360" className="axis" />
        <MonthAxis months={history.map(({ month }) => month)} y={108} x={x} />
      </svg>
      <p className="basis">
        <span>Orange months you bought more. Gray months you sent more.</span>
        <Evidence about="your net use by month">
          <p>
            We subtract one year-to-date reading from the next in SCE’s net
            metering table.
          </p>
          <table>
            <caption>Bought minus sent</caption>
            <thead>
              <tr>
                <th scope="col">Month</th>
                <th scope="col">kWh</th>
              </tr>
            </thead>
            <tbody>
              {history.map(({ month, net }) => (
                <tr key={month}>
                  <th scope="row">{fullMonth(month)}</th>
                  <td>{net.toLocaleString('en-US')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Evidence>
      </p>
    </>
  )
}
