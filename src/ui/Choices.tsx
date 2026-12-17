import { useId, type CSSProperties, type ReactNode } from 'react'
import Icon from './Icon'

type Props<Value extends string> = {
  legend: string
  /** For a question that the page heading already asks. */
  hideLegend?: boolean
  /** Puts a short question and its answers on one line. */
  inline?: boolean
  hint?: ReactNode
  /** Each answer, its label and an optional line shown once it is chosen. */
  options: readonly (readonly [Value, string, string?])[]
  value: Value | null
  onChange: (value: Value) => void
}

/** One question with a few answers, as native radio buttons in boxes. */
export default function Choices<Value extends string>({
  legend,
  hideLegend,
  inline,
  hint,
  options,
  value,
  onChange,
}: Props<Value>) {
  const name = useId()
  const about = options.find(([option]) => option === value)?.[2]
  const columns = options.length === 4 ? 2 : options.length
  return (
    <fieldset
      className={inline ? 'inline' : undefined}
      aria-describedby={hint ? name + 'hint' : undefined}
    >
      <legend className={hideLegend ? 'hidden' : undefined}>{legend}</legend>
      {hint && (
        <p className="hint" id={name + 'hint'}>
          {hint}
        </p>
      )}
      <div
        className="choices"
        style={{ '--columns': columns } as CSSProperties}
      >
        {options.map(([option, label]) => (
          <div key={option} className="choice">
            <input
              type="radio"
              id={name + option}
              name={name}
              value={option}
              checked={value === option}
              onChange={({ currentTarget }) => {
                onChange(option)
                // An answer can add a question below the visible part.
                const question = currentTarget.closest('fieldset')
                requestAnimationFrame(() =>
                  question?.nextElementSibling?.scrollIntoView({
                    block: 'nearest',
                  }),
                )
              }}
              required
            />
            <label htmlFor={name + option}>{label}</label>
            <Icon name="check" />
          </div>
        ))}
      </div>
      <p role="status" className="hint">
        {about}
      </p>
    </fieldset>
  )
}
