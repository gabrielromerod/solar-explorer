import type { Home } from '../shared/contracts/bill'

export default function RateReveal({ home }: { home: Home }) {
  const { rate, peakPrice, offPrice, peakWindow, energyRates = [] } = home
  const rates = energyRates.map((row) => 100 * (row.delivery + row.generation))
  const low = Math.min(...rates)
  const high = Math.max(...rates)
  if (
    !rates.length &&
    !rate &&
    !peakWindow &&
    peakPrice === undefined &&
    offPrice === undefined
  )
    return null
  return (
    <div className="rateReveal" role="status">
      <small>Your electricity plan</small>
      {rate && <strong>{rate}</strong>}
      {rates.length > 0 && (
        <span>
          {low.toFixed(2)}
          {low !== high && '–' + high.toFixed(2)}¢/kWh · Before fees and credits
        </span>
      )}
      {peakWindow && <span>Peak hours · {peakWindow}</span>}
      {peakPrice !== undefined && <span>Peak · {peakPrice}¢/kWh</span>}
      {offPrice !== undefined && <span>Off-peak · {offPrice}¢/kWh</span>}
    </div>
  )
}
