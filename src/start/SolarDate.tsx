import type { Approval } from '../../shared/contracts/home'
import Choices from '../ui/Choices'
import House from '../ui/House'
import { partsOf } from '../ui/parts'
import Screen from '../ui/Screen'
import { toYesNo, yesNo } from '../ui/yesNo'
import { useStep } from './useStep'

const dates = [
  [
    'before-2017',
    'Before July 2017',
    'NEM 1. Credits at the full price you pay.',
  ],
  [
    '2017-2023',
    'July 2017 to April 14, 2023',
    'NEM 2. Full price, less about 1¢ per kWh.',
  ],
  [
    'after-2023',
    'After April 14, 2023',
    'Usually the Solar Billing Plan, with much lower credits.',
  ],
  ['unsure', 'Not sure', 'Two quick questions will narrow it down.'],
] as const
const moves = [
  ['before-2017', 'Before July 2017'],
  ['2017-2023', 'July 2017 to April 14, 2023'],
  ['after-2023', 'After April 14, 2023'],
] as const

export default function SolarDate() {
  const { draft, dispatch, finish, editing, progress } = useStep('solar')
  const { approval } = draft
  const answer = (answers: Partial<Approval>) =>
    dispatch({ type: 'approval', answers })
  return (
    <Screen
      title="When was your solar approved?"
      intro="The date decides how much SCE credits you for the electricity you send back."
      progress={progress}
      house={<House {...partsOf(draft)} />}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          finish({ type: 'approval', answers: {} })
        }}
      >
        <Choices
          legend="SCE approved it"
          hideLegend
          options={dates}
          value={approval.approved}
          onChange={(approved) => answer({ approved })}
        />
        {approval.approved === 'after-2023' && (
          <Choices
            legend="Did your installer apply before April 15, 2023?"
            hint="SCE goes by the application date."
            options={yesNo}
            value={toYesNo(approval.appliedInTime)}
            onChange={(value) => answer({ appliedInTime: value === 'yes' })}
          />
        )}
        {approval.approved === 'unsure' && (
          <Choices
            legend="Did you move in before the panels were installed?"
            options={yesNo}
            value={toYesNo(approval.movedInFirst)}
            onChange={(value) => answer({ movedInFirst: value === 'yes' })}
          />
        )}
        {approval.approved === 'unsure' && approval.movedInFirst !== null && (
          <Choices
            legend="When did you move in?"
            options={moves}
            value={approval.livedHereSince}
            onChange={(livedHereSince) => answer({ livedHereSince })}
          />
        )}
        <div className="actions">
          <button className="action">
            {editing ? 'Save and return' : 'Continue'}
          </button>
        </div>
      </form>
    </Screen>
  )
}
