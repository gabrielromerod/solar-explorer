import { useId } from 'react'
import Icon, { type IconName } from './Icon'

type Props = {
  label: string
  /** What is being counted, for the button names: "Fewer panels". */
  unit: string
  icon: IconName
  /** Null until the person gives an answer. */
  value: number | null
  min?: number
  max: number
  onChange: (value: number) => void
}

export default function Stepper({
  label,
  unit,
  icon,
  value,
  min = 0,
  max,
  onChange,
}: Props) {
  const id = useId()
  const start = value ?? min - 1
  const set = (next: number) => {
    if (Number.isInteger(next)) onChange(Math.min(max, Math.max(min, next)))
  }
  return (
    <div className="setting">
      <Icon name={icon} />
      <label htmlFor={id}>{label}</label>
      <div className="stepper">
        <button
          type="button"
          aria-label={'Fewer ' + unit}
          aria-disabled={start <= min}
          onClick={() => set(start - 1)}
        >
          −
        </button>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          required
          value={value ?? ''}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => set(event.currentTarget.valueAsNumber)}
        />
        <button
          type="button"
          aria-label={'More ' + unit}
          aria-disabled={start >= max}
          onClick={() => set(start + 1)}
        >
          +
        </button>
      </div>
    </div>
  )
}
