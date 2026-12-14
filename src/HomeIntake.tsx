import ConfirmHome from './ConfirmHome'
import type { ConfirmedHome } from '../shared/contracts/profile'
import { billAddress, matchesHome } from './address'
import RatePlan from './RatePlan'
import { useState } from 'react'
import { homeSchema, type Home } from '../shared/contracts/bill'

const groups = [
  { title: 'Where is your home?', fields: ['address', 'zip'] },
  {
    title: 'How much electricity did you use?',
    fields: ['month', 'kwh', 'cost'],
  },
  {
    title: 'How are you billed?',
    fields: ['rate', 'peakWindow', 'peak', 'peakPrice', 'offPrice'],
  },
  { title: 'Do you have solar?', fields: ['exports', 'generation'] },
] as const
type Field = (typeof groups)[number]['fields'][number]
const labels: Record<Field, string> = {
  zip: 'Home ZIP code',
  address: 'Full home address',

  month: 'Billing month',
  kwh: 'Electricity bought from the grid (kWh)',
  cost: 'Amount due ($)',
  rate: 'Rate plan',
  peakWindow: 'Peak hours',
  peak: 'Grid use during peak hours (kWh)',
  peakPrice: 'Peak price (¢/kWh)',
  offPrice: 'Off-peak price (¢/kWh)',
  exports: 'Sent to the grid (kWh)',
  generation: 'Solar production (kWh)',
}
const numbers = new Set<Field>([
  'kwh',
  'cost',
  'peak',
  'peakPrice',
  'offPrice',
  'exports',
  'generation',
])
const needed = new Set<Field>(['address', 'month', 'kwh', 'cost'])
const fields = groups.flatMap((group) => group.fields)
export type BillMode = 'new' | 'add' | 'edit' | 'prices'
export default function HomeIntake({
  savedHome,
  mode,
  current,
  existingMonths,
  done,
  back,
}: {
  savedHome?: ConfirmedHome
  mode: BillMode
  current: Partial<Home>
  existingMonths: string[]
  done: (home: Home, location?: ConfirmedHome) => void
  back: () => void
}) {
  const editPrices = mode === 'prices'
  const editing = mode === 'edit' || editPrices
  const [location, setLocation] = useState(
    matchesHome(current, savedHome) ? savedHome : undefined,
  )
  function initial(record: Partial<Home>) {
    return Object.fromEntries(
      fields.map((field) => [
        field,
        field === 'address'
          ? billAddress(record.address, record.zip)
          : String(record[field] ?? ''),
      ]),
    )
  }
  const [values, setValues] = useState(() => initial(current))
  const [step, setStep] = useState<'amount' | 'summary' | number>(
    editing ? (editPrices ? 2 : 'summary') : 'amount',
  )
  const [err, setErr] = useState('')
  const group = typeof step === 'number' ? groups[step] : undefined
  const describe = (key: Field) => {
    const value = values[key]
    if (!value || (key === 'zip' && values.address?.includes(value))) return ''
    if (key === 'cost') return '$' + Number(value).toFixed(2)
    if (key === 'kwh') return value + ' kWh'
    if (key === 'peak') return value + ' kWh at peak'
    if (key === 'exports') return value + ' kWh exported'
    if (key === 'generation') return value + ' kWh generated'
    if (key === 'peakPrice' || key === 'offPrice')
      return value + '¢ ' + (key === 'peakPrice' ? 'peak' : 'off-peak')
    return value
  }
  function save() {
    const parsed = homeSchema.safeParse({
      provider: '',
      period: '',
      due: '',
      history: [],
      ...current,
      ...Object.fromEntries(
        fields.map((key) => [
          key,
          numbers.has(key)
            ? values[key]
              ? Number(values[key])
              : undefined
            : values[key],
        ]),
      ),
    })
    if (!parsed.success) {
      setErr('Check the billing month, usage and amount due.')
      setStep(1)
      return
    }
    const home = parsed.data
    if (current.month !== home.month) {
      home.due = ''
      home.period = ''
    }
    if (current.kwh !== home.kwh || current.exports !== home.exports) {
      delete home.periods
      delete home.net
    }
    if (home.exports !== undefined)
      home.net = Number((home.kwh - home.exports).toFixed(2))
    if ((home.peak ?? 0) > home.kwh) {
      setErr('Peak usage must be within your grid purchases.')
      setStep(2)
      return
    }
    if (existingMonths.includes(home.month)) {
      setErr('This month is already listed. Check the billing month.')
      setStep(1)
      return
    }
    done(home, location)
  }
  if (step === 'amount')
    return (
      <form
        className="intake"
        onSubmit={(e) => {
          e.preventDefault()
          setStep(location ? 1 : 0)
        }}
      >
        <h2>How much was your last electric bill?</h2>
        {location && <small>{location.address}</small>}
        <label>
          Bill amount ($)
          <input
            type="number"
            step="0.01"
            inputMode="decimal"
            required
            value={values.cost ?? ''}
            onChange={(e) => setValues({ ...values, cost: e.target.value })}
          />
        </label>
        <div className="questionActions">
          <button type="button" onClick={back}>
            ← Back
          </button>
          <button className="primary">Continue →</button>
        </div>
      </form>
    )
  if (step === 0)
    return (
      <ConfirmHome
        initial={values.address ?? ''}
        back={() => setStep(editing ? 'summary' : 'amount')}
        done={(home) => {
          setLocation(home)
          setValues({ ...values, address: home.address, zip: home.zip })
          setStep(editing ? 'summary' : 1)
        }}
      />
    )
  return (
    <form
      className="intake"
      onSubmit={(e) => {
        e.preventDefault()
        setErr('')
        if (editing && group && !editPrices) setStep('summary')
        else save()
      }}
    >
      <h2>{group?.title ?? 'Check your details'}</h2>
      {step === 1 && !editing && (
        <button type="button" onClick={() => setStep(0)}>
          Change home
        </button>
      )}
      {err && <div role="alert">{err}</div>}
      {group ? (
        <>
          {group.fields
            .filter(
              (key) =>
                key !== 'zip' &&
                key !== 'address' &&
                (editing || key !== 'cost'),
            )
            .map((key) =>
              key === 'rate' ? (
                <RatePlan
                  key={key}
                  value={values.rate ?? ''}
                  onChange={(rate) => setValues({ ...values, rate })}
                />
              ) : (
                <label key={key}>
                  {labels[key]}
                  {!needed.has(key) && ' (optional)'}
                  <input
                    required={needed.has(key)}
                    type={
                      key === 'month'
                        ? 'month'
                        : numbers.has(key)
                          ? 'number'
                          : 'text'
                    }
                    min={numbers.has(key) && key !== 'cost' ? 0 : undefined}
                    step={numbers.has(key) ? 'any' : undefined}
                    maxLength={100}
                    value={values[key] ?? ''}
                    onChange={(e) =>
                      setValues({ ...values, [key]: e.target.value })
                    }
                  />
                </label>
              ),
            )}
        </>
      ) : (
        groups.map(({ title, fields }, i) => (
          <button
            type="button"
            className="detailRow"
            key={title}
            onClick={() => setStep(i)}
          >
            <span>
              <b>{['Home', 'Bill', 'Rates', 'Solar'][i]}</b>
              <small>
                {fields.map(describe).filter(Boolean).join(' · ') ||
                  'Add details if known'}
              </small>
            </span>
            <b>Edit</b>
          </button>
        ))
      )}
      <div className="questionActions">
        {' '}
        <button
          type="button"
          className="link"
          onClick={() => {
            setErr('')
            if (!editing) setStep('amount')
            else if (group && !editPrices) setStep('summary')
            else back()
          }}
        >
          <span aria-hidden="true">←</span> Back
        </button>
        <button className="primary">
          {editing && (!group || editPrices) ? 'Save changes' : 'Continue'}
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </form>
  )
}
