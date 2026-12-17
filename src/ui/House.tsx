import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { Parts } from './parts'

const images = import.meta.glob<string>('../assets/home/*.webp', {
  eager: true,
  import: 'default',
  query: '?url',
})

// Where each part sits in the picture, in percent. Printed by the 3D render.
const spots = {
  panels: { left: 46.2, top: 35.5, side: 'above' },
  grid: { left: 75.3, top: 54.9, side: 'above' },
  car: { left: 26.8, top: 58, side: 'below' },
  battery: { left: 73.4, top: 60, side: 'below' },
} as const
export type Callout = {
  at: keyof typeof spots
  value: string
  label: string
  /** Where to change this answer. */
  to?: string
}

type Props = Parts & {
  evening?: boolean
  roof?: boolean
  callouts?: Callout[]
  /** Shown above the house. */
  children?: ReactNode
  /** Shown below the house. */
  below?: ReactNode
}

function describe({ solar, car, battery }: Parts, evening: boolean) {
  const has = [
    solar && 'solar panels',
    car && 'an electric car charging',
    battery && 'a home battery',
  ].filter(Boolean)
  return (
    (evening ? 'A home in the evening' : 'A home in daylight') +
    (has.length ? ' with ' + has.join(', ') : '')
  )
}

/** The home people build with their answers. */
export default function House({
  evening = false,
  roof = false,
  callouts = [],
  children,
  below,
  ...parts
}: Props) {
  const name = roof
    ? 'roof'
    : [
        'home',
        evening ? 'evening' : 'day',
        parts.solar && 'solar',
        parts.car && 'car',
        parts.battery && 'battery',
      ]
        .filter(Boolean)
        .join('-')
  const src = images[`../assets/home/${name}.webp`]!
  // The old picture stays underneath until the new one has faded in.
  const [shown, setShown] = useState(src)
  const [loaded, setLoaded] = useState(src)
  return (
    <div className="stage">
      <div className="view">
        {children}
        <div className="house">
          {shown !== src && (
            <img src={shown} alt="" width={1500} height={1050} />
          )}
          <img
            key={src}
            className={
              shown === src
                ? undefined
                : loaded === src
                  ? 'arriving'
                  : 'waiting'
            }
            onLoad={() => setLoaded(src)}
            src={src}
            alt={roof ? 'A roof from above' : describe(parts, evening)}
            width={1500}
            height={1050}
            onAnimationEnd={() => setShown(src)}
          />
          {roof && <span className="target" />}
          {callouts.length > 0 && (
            <dl className="callouts">
              {callouts.map(({ at, value, label, to }) => {
                const { left, top, side } = spots[at]
                return (
                  <div
                    key={at}
                    className={side}
                    style={{
                      left: left + '%',
                      ...(side === 'above'
                        ? { bottom: 100 - top + '%' }
                        : { top: top + '%' }),
                    }}
                  >
                    <dt>{label}</dt>
                    <dd>
                      {to ? (
                        <Link
                          to={to}
                          aria-label={`Change ${label.toLowerCase()}, ${value}`}
                        >
                          {value}
                        </Link>
                      ) : (
                        value
                      )}
                    </dd>
                  </div>
                )
              })}
            </dl>
          )}
        </div>
        {below}
      </div>
    </div>
  )
}
