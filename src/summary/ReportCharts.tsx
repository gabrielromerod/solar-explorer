import { useId, useRef, type ReactNode } from 'react'
import type { BillReading } from '../../shared/contracts/bill'
import { reportFor } from '../../shared/insights/report'
import { billDates, cents, kwh } from '../bill/describe'

export function Evidence({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  return (
    <>
      <button className="quiet" onClick={() => dialog.current?.showModal()}>
        How we got this
      </button>
      <dialog ref={dialog} aria-labelledby={id}>
        <h2 id={id}>How we got this</h2>
        {children}
        <form method="dialog">
          <button className="action">Close</button>
        </form>
      </dialog>
    </>
  )
}

type Bar = {
  label: string
  value: number
  display: string
  highlight?: boolean
}
export function Bars({ rows }: { rows: Bar[] }) {
  const max = Math.max(...rows.map((row) => row.value), Number.EPSILON)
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
              width={(100 * value) / max}
              height="1"
              fill={highlight ? 'var(--orange)' : 'var(--steel)'}
            />
          </svg>
        </div>
      ))}
    </dl>
  )
}

export function RateChart({ bill }: { bill: BillReading }) {
  const { rates, hours, source, evening } = reportFor(bill)
  if (!rates.length)
    return (
      <section>
        <h2>
          {bill.plan === 'D' ? 'Tiered pricing' : 'Hourly prices unavailable'}
        </h2>
        <p>
          {bill.plan === 'D'
            ? 'The price depends on how much you use. Moving a load to another hour won’t change its tier.'
            : 'We need both delivery and generation prices for each time period.'}
        </p>
      </section>
    )
  const bars = rates.flatMap(({ season, day, peak }) => {
    const name = season === 'summer' ? 'Summer' : 'Winter'
    return [
      { label: name + ' · noon', value: day, display: cents(day) },
      {
        label: name + ' · 6 pm',
        value: peak,
        display: cents(peak),
        highlight: true,
      },
    ]
  })
  return (
    <section>
      <h2>Weekday price per kWh</h2>
      <Bars rows={bars} />
      <p className="hint">Delivery + generation, before fees and discounts.</p>
      <Evidence>
        <p>
          {billDates(bill)} · {bill.plan}. Evening hours are {hours} on this{' '}
          <a href={source.url}>SCE schedule</a>. Summer runs June through
          September. Holidays can differ.
        </p>
        <p>
          We added SCE delivery and generation from {bill.community ?? 'SCE'}{' '}
          for each weekday period on the bill. Prices exclude fixed charges,
          surcharges, taxes and baseline credits.
        </p>
        {evening && (
          <p>
            Evening share = {kwh(evening.kwh)} bought on peak and mid peak ÷{' '}
            {kwh(evening.bought)} bought overall. Solar exports are counted
            separately.
          </p>
        )}
        {bill.dailyUse && (
          <p>
            Daily average on the bill: {kwh(bill.dailyUse.lastYear)} last year
            and {kwh(bill.dailyUse.thisYear)} this year. We divide the change by
            last year’s average.
          </p>
        )}
        <table>
          <caption>Printed prices in cents per kWh</caption>
          <thead>
            <tr>
              <th>Period</th>
              <th>Delivery</th>
              <th>Power</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {bill.periods.map((row, i) => (
              <tr key={i}>
                <th scope="row">
                  {row.season} {row.period}
                </th>
                <td>
                  {row.delivery === undefined ? '—' : cents(row.delivery)}
                </td>
                <td>
                  {row.generation === undefined ? '—' : cents(row.generation)}
                </td>
                <td>
                  {row.delivery === undefined || row.generation === undefined
                    ? '—'
                    : cents(row.delivery + row.generation)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Evidence>
    </section>
  )
}

const monthLabel = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})
export function History({ bill }: { bill: BillReading }) {
  const rows = bill.history
  if (rows.length < 2) return null
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.net)))
  const month = (s: string) => monthLabel.format(new Date(s + '-01'))
  const label = month(rows[0]!.month) + ' – ' + month(rows.at(-1)!.month)
  return (
    <section>
      <h2>Net kWh · {label}</h2>
      <svg
        className="history"
        viewBox={'0 0 ' + rows.length * 20 + ' 96'}
        role="img"
        aria-label="Monthly net electricity. Above zero means more bought, below means more sent. Values are in How we got this."
      >
        <path d={'M0 40H' + rows.length * 20} stroke="currentColor" />
        {rows.map(({ month, net }, i) => {
          const height = (Math.abs(net) / max) * 38
          return (
            <g key={month}>
              <rect
                x={20 * i + 3}
                y={net > 0 ? 40 - height : 40}
                width="14"
                height={height}
                fill={net > 0 ? 'var(--orange)' : 'var(--steel)'}
              />
              {rows.length <= 12 && (
                <text
                  x={20 * i + 10}
                  y="92"
                  textAnchor="middle"
                  fontSize="9"
                  fill="currentColor"
                >
                  {month.slice(5)}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      <p className="hint">
        Above zero you bought more. Below zero you sent more.
      </p>
      <Evidence>
        <p>
          Each bar is one billing period. We subtract consecutive year-to-date
          readings from SCE’s net metering table.
        </p>
        <table>
          <caption>Grid purchases minus exports</caption>
          <thead>
            <tr>
              <th>Month</th>
              <th>Net kWh</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.month}>
                <th scope="row">{month(row.month)}</th>
                <td>{row.net.toLocaleString('en-US')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Evidence>
    </section>
  )
}
