import { useEffect, useState } from 'react'
import { useDraft } from '../draft/useDraft'
import { priceNow } from '../../shared/insights/prices'

const cents = (price: number) => Math.round(price * 100) + '¢'
const clock = (hour: number) =>
  ((hour + 11) % 12) + 1 + (hour < 12 ? ' am' : ' pm')

/** The price of electricity right now, in the header of every page. */
export default function PriceNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  const [{ bill }] = useDraft()
  if (
    bill &&
    (bill.community || bill.discounted || !bill.plan || bill.plan === 'D')
  )
    return bill.plan ? (
      <p className="price">
        <strong>{bill.plan}</strong>
      </p>
    ) : null
  const plan = bill?.plan ?? 'TOU-D-4-9PM'
  const { price, next, from } = priceNow(now, plan === 'D' ? undefined : plan)
  return (
    <p className="price">
      <strong>
        {cents(price)} <span className="roomy">per kWh </span>now
      </strong>
      <span className="roomy">
        {from !== null && `${cents(next)} from ${clock(from)} on `}
        {plan}
      </span>
    </p>
  )
}
