import type { Home } from '../shared/contracts/bill'
import type { ChargingRates } from '../shared/contracts/profile'
import { daytimeBalance } from './timeOfUse'
import { useState } from 'react'

const cents = (price: number) => price.toFixed(2) + '¢'
export default function RateGuide({
  home,
  options,
  onEV,
}: {
  home: Home
  options: ChargingRates[]
  onEV: (rates: ChargingRates) => void
}) {
  const [index, choose] = useState(0)
  const rates = options[index] ?? options[0]!
  const day = rates.day ?? rates.regular
  const balance = daytimeBalance(home)
  const winter = rates.label === 'Winter'
  const mixed =
    options.some((r) => r.label === 'Winter') &&
    options.some((r) => r.label?.startsWith('Summer'))
  const difference = (rates.peak - day) / 10
  return (
    <div className="rateGuide" data-season={winter ? 'winter' : 'summer'}>
      <h2>Why the hour matters</h2>
      <p>
        <b>{home.rate}</b> ·{' '}
        {mixed
          ? 'Your bill covers both summer and winter prices.'
          : winter
            ? 'Winter prices · October–May'
            : 'Summer prices · June–September'}
      </p>
      {options.length > 1 && (
        <div
          className="seasonSwitch"
          role="group"
          aria-label="Compare rate periods"
        >
          {options.map((option, i) => (
            <button
              key={option.label}
              aria-pressed={i === index}
              onClick={() => choose(i)}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
      <div aria-live="polite">
        <p>One kWh is one unit of electricity. Here’s what you pay for it.</p>
        <div className="rateTimeline">
          {[
            ['8 am–4 pm', day],
            ['4–9 pm', rates.peak],
            ['9 pm–8 am', rates.regular],
          ].map(([time, value]) => (
            <div key={time}>
              <span>{time}</span>
              <strong>{cents(Number(value))}</strong>
            </div>
          ))}
        </div>
        <p>
          {difference > 0
            ? 'Moving 10 kWh from evening to daytime cuts energy charges by about $' +
              difference.toFixed(2) +
              '.'
            : 'Compare prices before changing your routine.'}
        </p>
        <small>
          Delivery plus generation, before taxes, fees and credits.{' '}
          {winter
            ? 'Winter rates run October–May.'
            : 'Summer rates run June–September.'}
        </small>
      </div>
      {home.exports !== undefined && home.exports > 0 && (
        <>
          <h2>Where your solar power goes</h2>
          <p>
            Home appliances use your solar power first. Extra power goes to the
            grid. As sunlight fades, you buy any shortfall unless a battery
            covers it.
          </p>
          <p>
            {winter
              ? 'Winter days are shorter. Run laundry in late morning while the sun is up.'
              : 'Summer days are longer. Use surplus solar through the afternoon and finish before 4 pm.'}
          </p>
          {winter && balance && balance.surplus > 0 && (
            <p>
              <b>Winter daytime · 8 am–4 pm</b>
              <br />
              You sent back {balance.exports} kWh and bought {balance.imports}{' '}
              kWh. The {balance.surplus} kWh left over offsets about $
              {balance.value.toFixed(2)} at {cents(balance.price)} per kWh.
            </p>
          )}
          {winter && balance && balance.surplus > 0 && difference > 0 && (
            <p>
              For each 1 kWh you send back in that window and buy again at 4–9
              pm, the price gap is {cents(rates.peak - day)}.
            </p>
          )}
          <small>
            A bill credit lowers what you owe. It isn’t a cash payout. The bill
            shows time blocks, not exact hours of production.
          </small>
        </>
      )}
      <button className="secondary" onClick={() => onEV(rates)}>
        Compare EV charging times →
      </button>
    </div>
  )
}
