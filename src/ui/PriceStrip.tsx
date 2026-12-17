import { useEffect, useState } from 'react'
import { priceNow } from '../../shared/insights/priceNow'

const cents = (price: number) => Math.round(price * 100) + '¢'
const clock = (hour: number) =>
  ((hour + 11) % 12) + 1 + (hour < 12 ? ' am' : ' pm')

/** The price of electricity right now, across the top of every page. */
export default function PriceStrip() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  const { price, next, from } = priceNow(now)
  return (
    <p className="strip">
      <strong>{cents(price)} per kWh right now</strong>{' '}
      <span>
        {from !== null && `${cents(next)} from ${clock(from)} on `}SCE’s 4–9 pm
        plan
      </span>
    </p>
  )
}
