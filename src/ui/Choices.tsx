import { useId, type ReactNode } from 'react'

type Props<Value extends string> = {
  legend: string
  hint?: ReactNode
  options: readonly (readonly [Value, string])[]
  value: Value | null
  onChange: (value: Value) => void
}

/** One question with a few answers, as native radio buttons. */
export default function Choices<Value extends string>({
  legend,
  hint,
  options,
  value,
  onChange,
}: Props<Value>) {
  const name = useId()
  return (
    <fieldset aria-describedby={hint ? name + 'hint' : undefined}>
      <legend>{legend}</legend>
      {hint && (
        <p className="hint" id={name + 'hint'}>
          {hint}
        </p>
      )}
      <div className="choices">
        {options.map(([option, label]) => (
          <label key={option} className="choice">
            <input
              type="radio"
              name={name}
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
              required
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
