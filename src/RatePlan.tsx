import { useState } from 'react'

const plans = ['Time of use', 'Tiered', 'Flat rate']
const scePlans = ['TOU-D-4-9PM', 'TOU-D-5-8PM', 'TOU-D-PRIME']
export default function RatePlan({
  value,
  onChange,
  hint,
}: {
  value: string
  onChange: (value: string) => void
  hint?: string
}) {
  const [other, setOther] = useState(
    Boolean(value) && ![...plans, ...scePlans].includes(value),
  )
  return (
    <>
      <label>
        Rate plan (optional)
        <select
          name="plan"
          aria-describedby={hint}
          value={other ? 'other' : value}
          onChange={(e) => {
            const custom = e.target.value === 'other'
            setOther(custom)
            onChange(custom ? '' : e.target.value)
          }}
        >
          <option value="">I’m not sure</option>
          {plans.map((plan) => (
            <option key={plan}>{plan}</option>
          ))}
          <optgroup label="Southern California Edison">
            {scePlans.map((plan) => (
              <option key={plan}>{plan}</option>
            ))}
          </optgroup>
          <option value="other">Other plan</option>
        </select>
      </label>
      {other && (
        <label>
          Plan name
          <input
            name="customPlan"
            maxLength={100}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        </label>
      )}
    </>
  )
}
