import { Link } from 'react-router'
import { confirmedCount } from '../../shared/contracts/home'
import { routes } from '../../shared/routes'
import { kilowattsOf } from '../../shared/insights/solar'
import Screen from '../ui/Screen'
import { useStep } from './useStep'

const panels = 20

/** A schematic roof, independent of map services and real buildings. */
function Illustration() {
  return (
    <div className="stage sampleRoof">
      <svg
        viewBox="0 0 420 236"
        role="img"
        aria-label="Sample roof with four rows of five panels"
      >
        <path className="roofTiles" d="M10 118 68 20h284l58 98-58 98H68Z" />
        <path
          className="roofRidge"
          d="M68 20l26 98-26 98m284-196-26 98 26 98M10 118h84m232 0h84"
        />
        {Array.from({ length: panels }, (_, i) => (
          <g
            key={i}
            transform={`translate(${100 + (i % 5) * 45} ${65 + Math.floor(i / 5) * 27})`}
          >
            <rect width="40" height="22" rx="1" />
            <path d="M8 0v22M16 0v22M24 0v22M32 0v22M0 11h40" />
          </g>
        ))}
      </svg>
    </div>
  )
}

export default function SampleRoof() {
  const { draft, dispatch, finish, progress, editing } = useStep('roof')
  return (
    <Screen
      title="A sample roof with 20 panels"
      intro={draft.address}
      progress={progress}
      house={<Illustration />}
    >
      <p>
        PVWatts estimates how much this {kilowattsOf(panels)} kW system could
        produce in Riverside on a south-facing roof tilted 20°.
      </p>
      <div className="actions">
        <button
          className="action"
          type="button"
          onClick={() =>
            finish({ type: 'count', panels: confirmedCount(panels) })
          }
        >
          {editing ? 'Return to report' : 'Use this sample roof'}
        </button>
        <Link
          className="quiet"
          to={routes.address}
          onClick={() => dispatch({ type: 'own-roof' })}
        >
          Check your own roof
        </Link>
      </div>
      <p className="hint">
        Checking your roof keeps the sample bill. Nothing in this example is
        saved to your account.
      </p>
    </Screen>
  )
}
