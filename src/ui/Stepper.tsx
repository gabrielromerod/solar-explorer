import { useId } from 'react'

type Props = {
  label: string
  /** What is being counted, for the button names: "Fewer panels". */
  unit: string
  hint?: string
  value: number
  min?: number
  max: number
  onChange: (value: number) => void
}

export default function Stepper({
  label,
  unit,
  hint,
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
    <div className="stepper">
      <label htmlFor={id}>{label}</label>
      {hint && (
        <p className="hint" id={id + 'hint'}>
          {hint}
        </p>
      )}
      <div>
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
          aria-describedby={hint ? id + 'hint' : undefined}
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
