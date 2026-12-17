/** One example summer weekday: solar above the price of each hour. */
export default function DayStrip({ solar }: { solar: boolean }) {
  return (
    <figure className="day">
      <svg
        viewBox={solar ? '0 0 360 178' : '0 126 360 52'}
        role="img"
        aria-label={
          (solar ? 'Solar peaks near noon. ' : '') +
          'Electricity costs 34 cents per kWh, and 60 cents from 4 to 9 pm.'
        }
      >
        {solar && (
          <polygon
            className="producing"
            points="93,128 122,95 151,48 180,25 209,39 238,79 267,119 282,128"
          />
        )}
        <rect className="cheap" x="6" y="134" width="230" height="22" />
        <rect className="expensive" x="238" y="134" width="70" height="22" />
        <rect className="cheap" x="310" y="134" width="44" height="22" />
        <g className="onBar">
          <text x="80" y="149">
            34¢ per kWh
          </text>
          <text x="262" y="149">
            60¢
          </text>
        </g>
        <g className="axis">
          <text x="6" y="173">
            12 am
          </text>
          <text x="165" y="173">
            12 pm
          </text>
          <text x="224" y="173">
            4 pm
          </text>
          <text x="296" y="173">
            9 pm
          </text>
        </g>
      </svg>
      <figcaption className="hint">
        Summer weekday, modeled. Your bill gives totals, not hours.
      </figcaption>
    </figure>
  )
}
