import { useId } from 'react'
import Icon, { type IconName } from './Icon'

type Props = {
  label: string
  /** What is being counted, for the button names: "Fewer panels". */
  unit: string
  icon: IconName
  value: number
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
          aria-disabled={value <= min}
          onClick={() => set(value - 1)}
        >
          −
        </button>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={value}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => set(event.currentTarget.valueAsNumber)}
        />
        <button
          type="button"
          aria-label={'More ' + unit}
          aria-disabled={value >= max}
          onClick={() => set(value + 1)}
        >
          +
        </button>
      </div>
    </div>
  )
}
