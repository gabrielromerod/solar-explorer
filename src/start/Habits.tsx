import { dryerLoad, tou49 } from '../../shared/rates/sce'
import { hasSolar, type Habits as Answers } from '../draft/draft'
import Choices from '../ui/Choices'
import Screen from '../ui/Screen'
import Stepper from '../ui/Stepper'
import { toYesNo, yesNo } from '../ui/yesNo'
import { useStep } from './useStep'

const ev = [
  ['yes', 'Yes'],
  ['planning', 'Planning to'],
  ['no', 'No'],
] as const
const charging = [
  ['day', 'During the day'],
  ['evening', 'From 4 to 9 pm'],
  ['night', 'After 9 pm'],
] as const
const dollars = (price: number) => '$' + (dryerLoad * price).toFixed(2)

export default function Habits() {
  const { draft, dispatch, finish, editing, progress } = useStep('habits')
  const { habits } = draft
  const answer = (changes: Partial<Answers>) =>
    dispatch({ type: 'habits', habits: changes })
  const { weekdayPeak, other } = tou49.summer
  return (
    <Screen
      title="What runs in the evening?"
      intro={`On a summer weekday, one dryer load costs about ${dollars(weekdayPeak)} at 5 pm and ${dollars(other)} at 3 pm on SCE’s 4–9 pm plan.`}
      progress={progress}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          finish({ type: 'confirm-habits' })
        }}
      >
        <section>
          <h2>From 4 to 9 pm</h2>
          <label className="choice">
            <input
              type="checkbox"
              checked={habits.airConditioning}
              onChange={(event) =>
                answer({ airConditioning: event.currentTarget.checked })
              }
            />
            The air conditioning runs
          </label>
          <Stepper
            label="Dryer loads a week"
            unit="dryer loads"
            max={30}
            value={habits.dryerLoads}
            onChange={(dryerLoads) => answer({ dryerLoads })}
          />
          <Stepper
            label="Dishwasher runs a week"
            unit="dishwasher runs"
            max={30}
            value={habits.dishwasherRuns}
            onChange={(dishwasherRuns) => answer({ dishwasherRuns })}
          />
        </section>
        <Choices
          legend="Do you have an electric car?"
          options={ev}
          value={habits.ev}
          onChange={(value) => answer({ ev: value })}
        />
        {habits.ev !== null && habits.ev !== 'no' && (
          <>
            <div className="field">
              <label htmlFor="miles">Miles you drive a week (optional)</label>
              <input
                id="miles"
                type="number"
                inputMode="numeric"
                min={0}
                max={5000}
                value={habits.weeklyMiles ?? ''}
                onChange={(event) => {
                  const miles = event.currentTarget.valueAsNumber
                  if (Number.isNaN(miles)) answer({ weeklyMiles: null })
                  else if (miles >= 0 && miles <= 5000)
                    answer({ weeklyMiles: miles })
                }}
              />
            </div>
            <Choices
              legend={
                habits.ev === 'yes'
                  ? 'When do you usually charge it?'
                  : 'When would you charge it?'
              }
              options={charging}
              value={habits.charging}
              onChange={(value) => answer({ charging: value })}
            />
          </>
        )}
        {hasSolar(draft) && (
          <Choices
            legend="Do you have a home battery?"
            options={yesNo}
            value={toYesNo(habits.battery)}
            onChange={(value) => answer({ battery: value === 'yes' })}
          />
        )}
        <div className="actions">
          <button className="action">
            {editing ? 'Save and return' : 'See my summary'}
          </button>
        </div>
      </form>
    </Screen>
  )
}
