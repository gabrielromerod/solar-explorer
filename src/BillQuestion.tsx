import HomeAddress from './HomeAddress'
import { fullAddress } from '../shared/contracts/solar'
import { addressZip } from './address'
import { useState } from 'react'
import RatePlan from './RatePlan'
import { questions, type Question } from './billQuestions'
import type { Home } from '../shared/contracts/bill'

export default function BillQuestion({
  question,
  records,
  answer,
  back,
}: {
  question: Question
  records: Partial<Home>[]
  answer: (records: Partial<Home>[]) => void
  back: () => void
}) {
  const { field, index, hint } = question
  const { title, label, type } = questions[field]
  const optional = field === 'rate'
  const [street, setStreet] = useState(records[index]?.address ?? '')
  const [invalid, setInvalid] = useState(false)
  const [plan, setPlan] = useState('')
  function submit(value: string) {
    const updated = {
      ...records[index],
      [field]: type === 'number' ? Number(value) : value.trim(),
    }
    if (field === 'zip') {
      if (!fullAddress.safeParse(value).success) {
        setInvalid(true)
        return
      }
      updated.zip = addressZip(value)
      updated.address = value.trim()
    }
    if (field === 'month') {
      updated.period = ''
      updated.due = ''
    }
    answer(records.map((row, i) => (i === index ? updated : row)))
  }
  return (
    <form
      className="intake"
      onSubmit={(event) => {
        event.preventDefault()
        submit(
          optional
            ? plan
            : String(new FormData(event.currentTarget).get('answer') ?? ''),
        )
      }}
    >
      {records.length > 1 && (
        <small>
          Bill {index + 1} of {records.length}
        </small>
      )}
      <h2>{title}</h2>
      {field !== 'zip' && (
        <small id="answerHint" aria-live="polite">
          {hint}
        </small>
      )}
      {invalid && (
        <div role="alert">
          Enter your street number, city, state and ZIP code.
        </div>
      )}
      {field === 'zip' ? (
        <HomeAddress
          value={street}
          onChange={(value) => {
            setInvalid(false)
            setStreet(value)
          }}
          invalid={invalid}
        />
      ) : optional ? (
        <RatePlan value={plan} onChange={setPlan} hint="answerHint" />
      ) : (
        <label>
          {label}
          <input
            aria-describedby="answerHint"
            name="answer"
            type={type}
            required
            min={field === 'kwh' || field === 'peak' ? 0 : undefined}
            max={field === 'peak' ? records[index]?.kwh : undefined}
            step={type === 'number' ? 'any' : undefined}
            maxLength={100}
          />
        </label>
      )}
      <div className="questionActions">
        <button type="button" className="link" onClick={back}>
          <span aria-hidden="true">←</span> Back to files
        </button>
        <button className="primary">
          Continue <span aria-hidden="true">→</span>
        </button>
      </div>
    </form>
  )
}
