import { loads } from '../../shared/rates/assumptions'
import { timePrices } from '../../shared/rates/sce'
import { hasSolar, type Habits as Answers } from '../draft/draft'
import Choices from '../ui/Choices'
import House from '../ui/House'
import { partsOf } from '../ui/parts'
import Icon from '../ui/Icon'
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
const dollars = (price: number) =>
  '$' + (loads.dryer.kwhPerLoad * price).toFixed(2)

export default function Habits() {
  const { draft, dispatch, finish, editing, progress } = useStep('habits')
  const { habits } = draft
  const answer = (changes: Partial<Answers>) =>
    dispatch({ type: 'habits', habits: changes })
  const { weekdayPeak, other } = timePrices['TOU-D-4-9PM'].summer
  return (
    <Screen
      title="What runs from 4 to 9 pm?"
      intro={`On a summer weekday, a dryer load costs about ${dollars(weekdayPeak)} at 5 pm and ${dollars(other)} at 3 pm.`}
      progress={progress}
      house={<House evening {...partsOf(draft)} />}
    >
      <form
        className="pair"
        onSubmit={(event) => {
          event.preventDefault()
          finish({ type: 'confirm-habits' })
        }}
      >
        <div>
          <div className="setting">
            <Icon name="cooling" />
            <label htmlFor="cooling">Air conditioning is on</label>
            <input
              id="cooling"
              className="switch"
              type="checkbox"
              role="switch"
              checked={habits.airConditioning}
              onChange={(event) =>
                answer({ airConditioning: event.currentTarget.checked })
              }
            />
          </div>
          <Stepper
            label="Dryer loads a week"
            unit="dryer loads"
            icon="dryer"
            max={30}
            value={habits.dryerLoads}
            onChange={(dryerLoads) => answer({ dryerLoads })}
          />
          <Stepper
            label="Dishwasher runs a week"
            unit="dishwasher runs"
            icon="dishwasher"
            max={30}
            value={habits.dishwasherRuns}
            onChange={(dishwasherRuns) => answer({ dishwasherRuns })}
          />
        </div>
        <Choices
          legend="Do you have an electric car?"
          options={ev}
          value={habits.ev}
          onChange={(value) => answer({ ev: value })}
        />
        {habits.ev !== null && habits.ev !== 'no' && (
          <>
            <div className="setting">
              <Icon name="car" />
              <label htmlFor="miles">Miles a week (optional)</label>
              <input
                id="miles"
                className="amount"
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
            inline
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
