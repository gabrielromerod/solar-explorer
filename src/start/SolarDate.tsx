import type { Approval } from '../../shared/insights/nem'
import Choices from '../ui/Choices'
import Screen from '../ui/Screen'
import { toYesNo, yesNo } from '../ui/yesNo'
import { useStep } from './useStep'

const dates = [
  ['before-2017', 'Before July 2017'],
  ['2017-2023', 'July 2017 to April 14, 2023'],
  ['after-2023', 'After April 14, 2023'],
  ['unsure', 'Not sure'],
] as const
const moves = [
  ['before-2017', 'Since before July 2017'],
  ['2017-2023', 'Since July 2017 to April 14, 2023'],
  ['after-2023', 'Since after April 14, 2023'],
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
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          finish({ type: 'approval', answers: {} })
        }}
      >
        <Choices
          legend="SCE approved it"
          options={dates}
          value={approval.approved}
          onChange={(approved) => answer({ approved })}
        />
        {approval.approved === 'after-2023' && (
          <Choices
            legend="Did your installer apply before April 15, 2023?"
            hint="SCE goes by the application date, not the day it was switched on."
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
            legend="How long have you lived here?"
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
