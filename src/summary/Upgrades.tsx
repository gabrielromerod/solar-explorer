import { useId, useState } from 'react'
import type { BillReading } from '../../shared/contracts/bill'
import { horizons, type Range } from '../../shared/insights/finance'
import {
  compareUpgrades,
  type Quotes,
  type Upgrade,
  type UpgradeId,
} from '../../shared/insights/upgrades'
import { noteText, dollars, standing } from '../../shared/insights/wording'
import { battery, loan, solarPrice } from '../../shared/rates/assumptions'
import { hasSolar } from '../draft/draft'
import { useDraft } from '../draft/useDraft'
import Choices from '../ui/Choices'
import { Evidence, Proof } from './Evidence'
import Frame from './Frame'
import Sections from './Sections'
import { useReport } from './useReport'

const names: Record<UpgradeId, string> = {
  panels: 'Panels',
  battery: 'Battery',
  both: 'Both',
}

/** Short amounts, such as "+$6.2k". */
const signed = (value: number) =>
  (Math.round(value) < 0 ? '−' : '+') +
  (Math.abs(value) < 1000
    ? dollars(value)
    : '$' + (Math.abs(value) / 1000).toFixed(1) + 'k')

/** One result, as a bar from its low to its high end, and in numbers. */
function Cell({ range, scale }: { range: Range; scale: number }) {
  const { low, high } = range
  const at = (value: number) => 50 + (50 * value) / scale
  // Wide enough to see when both ends are the same.
  const [from, to] = [at(low) - 1, at(high) + 1]
  const same = signed(low) === signed(high)
  return (
    <td>
      <svg
        viewBox="0 0 100 8"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="payoff"
      >
        {from < 50 && (
          <rect
            x={from}
            width={Math.min(to, 50) - from}
            height="8"
            fill="var(--steel)"
          />
        )}
        {to > 50 && (
          <rect
            x={Math.max(from, 50)}
            width={to - Math.max(from, 50)}
            height="8"
            fill="var(--orange)"
          />
        )}
        <path d="M50 0V8" stroke="currentColor" strokeWidth="1" />
      </svg>
      {signed(low)}
      {!same && (
        <>
          {' '}
          <span className="nowrap">to {signed(high)}</span>
        </>
      )}
    </td>
  )
}

function Comparison({ upgrade }: { upgrade: Upgrade }) {
  const { results } = upgrade
  const scale = Math.max(
    1,
    ...horizons.flatMap((years) => {
      const { cash, loan, lease } = results[years]
      return [cash, loan, ...(lease ? [lease] : [])].flatMap(
        ({ low, high }) => [Math.abs(low), Math.abs(high)],
      )
    }),
  )
  return (
    <table className="compare">
      <caption>Estimated dollars ahead (+) or behind (−)</caption>
      <thead>
        <tr>
          <th scope="col">
            <span className="hidden">Payment</span>
          </th>
          {horizons.map((years) => (
            <th scope="col" key={years}>
              {years} years
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">Cash</th>
          {horizons.map((years) => (
            <Cell key={years} range={results[years].cash} scale={scale} />
          ))}
        </tr>
        <tr>
          <th scope="row">Loan</th>
          {horizons.map((years) => (
            <Cell key={years} range={results[years].loan} scale={scale} />
          ))}
        </tr>
        <tr>
          <th scope="row">Lease saves</th>
          {horizons.map((years) => {
            const { lease, leaseLimit } = results[years]
            return lease ? (
              <Cell key={years} range={lease} scale={scale} />
            ) : (
              <td key={years}>
                {leaseLimit < 1
                  ? 'at no price'
                  : `under $${Math.floor(leaseLimit)} a month`}
              </td>
            )
          })}
        </tr>
      </tbody>
    </table>
  )
}

function Amount({
  label,
  unit,
  usual,
  max,
  value,
  onChange,
}: {
  label: string
  unit: '$' | '%'
  /** What we use when the field is empty. */
  usual: string
  max: number
  value: number | null | undefined
  onChange: (value: number | null) => void
}) {
  const id = useId()
  return (
    <div className="setting quote">
      <label htmlFor={id}>
        {label}
        <small id={id + 'usual'}>{usual}</small>
      </label>
      <span>
        {unit === '$' && '$'}
        <input
          id={id}
          className="amount"
          type="number"
          inputMode="decimal"
          min={0}
          max={max}
          step="any"
          aria-describedby={id + 'usual'}
          value={value ?? ''}
          onChange={(event) => {
            const next = event.currentTarget.valueAsNumber
            if (Number.isNaN(next)) onChange(null)
            else if (next >= 0 && next <= max) onChange(next)
          }}
        />
        {unit === '%' && '%'}
      </span>
    </div>
  )
}

function Costs({ upgrade }: { upgrade: Upgrade }) {
  const [{ quotes }, dispatch] = useDraft()
  const set = (changes: Quotes) => dispatch({ type: 'quotes', quotes: changes })
  const { id, kilowatts } = upgrade
  return (
    <>
      <h2>Your quotes</h2>
      <p className="hint">
        Add what an installer offered. Until then we use typical prices.
      </p>
      <div>
        {id !== 'battery' && (
          <Amount
            label="Panel price"
            unit="$"
            usual={`Typical: ${dollars(kilowatts! * 1000 * solarPrice.perWatt)} for ${kilowatts!.toLocaleString('en-US', { maximumFractionDigits: 1 })} kW`}
            max={1_000_000}
            value={quotes.panels}
            onChange={(panels) => set({ panels })}
          />
        )}
        {id !== 'panels' && (
          <Amount
            label="Battery price"
            unit="$"
            usual={`Typical: ${dollars(battery.kwh * battery.pricePerKwh)} for ${battery.kwh} kWh`}
            max={1_000_000}
            value={quotes.battery}
            onChange={(price) => set({ battery: price })}
          />
        )}
        <Amount
          label="Loan rate"
          unit="%"
          usual={`Typical: ${(loan.low * 100).toFixed(2)}% to ${(loan.high * 100).toFixed(2)}%, 15 years`}
          max={100}
          value={
            quotes.loanRate == null
              ? null
              : Number((quotes.loanRate * 100).toFixed(4))
          }
          onChange={(rate) =>
            set({ loanRate: rate === null ? null : rate / 100 })
          }
        />
        <Amount
          label="Lease payment"
          unit="$"
          usual="First month, rising 2% a year"
          max={1_000_000}
          value={quotes.leases?.[id]}
          onChange={(payment) =>
            set({ leases: { ...quotes.leases, [id]: payment } })
          }
        />
      </div>
    </>
  )
}

/** Why this bill has nothing to compare, and what would help. */
function whyNot(bill: BillReading | null) {
  if (bill?.plan === 'D')
    return 'Your plan has the same price all day, so a battery has nothing to shift. To compare one, look at SCE’s time-of-use plans first.'
  if (!bill?.plan)
    return 'We don’t have the prices of the plan on this bill, so we can’t tell what an upgrade would save.'
  if (bill.community)
    return `${bill.community} sets part of your price, and this bill shows it for one season only. A bill from the other half of the year completes it.`
  return 'This bill doesn’t show what you bought in the evening. Add a bill that lists it by time of day.'
}

/** The insight that explains each upgrade. */
const rule = (id: UpgradeId, solar: boolean) =>
  !solar && id !== 'battery'
    ? 'U1'
    : ({ panels: 'U2', battery: 'B1', both: 'U3' } as const)[id]

export default function Upgrades() {
  const {
    draft,
    bill,
    answers,
    earlierBills,
    production,
    planes,
    find,
    waiting,
  } = useReport()
  const [chosen, setChosen] = useState<UpgradeId | null>(null)
  const solar = hasSolar(draft)
  const upgrades = bill
    ? compareUpgrades(
        { bill, earlierBills, answers, production, planes },
        draft.quotes,
      )
    : []
  const best = upgrades.reduce<Upgrade | undefined>(
    (top, each) =>
      !top || each.results[15].cash.low > top.results[15].cash.low ? each : top,
    undefined,
  )
  const shown = upgrades.find(({ id }) => id === chosen) ?? best
  if (!shown)
    return (
      <Frame
        view="upgrades"
        title={waiting ? 'Comparing your options' : 'We can’t compare yet'}
        intro={
          waiting
            ? 'Estimating what panels would make at your home.'
            : whyNot(bill)
        }
      />
    )
  const { id, results, quoted, notes } = shown
  const insight = find(rule(id, solar))
  // An assumed roof is always said. A measured one needs no warning.
  const warnings = [
    ...notes.filter((note) => note === 'roof-assumed'),
    ...notes.filter((note) => !note.startsWith('roof-')).slice(0, 1),
  ]
  const what =
    id === 'battery'
      ? 'A battery'
      : (solar ? 'Adding ' : '') +
        `${shown.panelCount} ${solar ? 'more ' : ''}panels` +
        (id === 'both' ? ' and a battery' : '')
  return (
    <Frame
      view="upgrades"
      title={`${what}: ${standing(results[15].cash)}`}
      intro={`After 15 years, paid in cash at ${quoted ? 'your' : 'a typical'} ${dollars(shown.price)}.`}
    >
      <Sections
        sections={[
          {
            name: 'Compare',
            content: (
              <>
                {upgrades.length > 1 && (
                  <Choices
                    legend="Upgrade to compare"
                    hideLegend
                    options={upgrades.map(
                      (each) => [each.id, names[each.id]] as const,
                    )}
                    value={id}
                    onChange={setChosen}
                  />
                )}
                <Comparison upgrade={shown} />
                <div className="basis">
                  {warnings.length > 0 && (
                    <span>
                      {warnings.map((note) => noteText[note]).join(' ')}
                    </span>
                  )}
                  {insight && (
                    <Evidence about="this comparison">
                      <p>
                        It saves about {dollars(shown.firstYear)} in the first
                        year.
                        {insight.id === 'U2' || insight.id === 'U3'
                          ? ' Confirm the size with SCE before signing, so you keep your credit rules.'
                          : ''}
                      </p>
                      <Proof insight={{ ...insight, notes }} />
                      <p className="hint">
                        Cash is savings minus the price. A loan also counts what
                        you still owe. A second battery is bought in year 15,
                        and the life it has left at 20 years is taken off.
                        Outages aren’t priced.
                      </p>
                    </Evidence>
                  )}
                </div>
              </>
            ),
          },
          { name: 'Your quotes', content: <Costs upgrade={shown} /> },
        ]}
      />
    </Frame>
  )
}
