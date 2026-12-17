import { useState } from 'react'
import House from '../ui/House'
import Screen from '../ui/Screen'
import Stepper from '../ui/Stepper'
import { useStep } from './useStep'

// Stands in for the Google roof check until it is connected.
const exampleCount = 18

export default function Roof() {
  const { draft, dispatch, finish, editing, progress } = useStep('roof')
  const [found, setFound] = useState(draft.panelCount !== null)
  const count = draft.panelCount || exampleCount
  if (!found)
    return (
      <Screen
        title="Is this your roof?"
        intro={draft.address}
        example="Example roof. The Google map isn’t connected yet."
        progress={progress}
        house={<House roof />}
      >
        <div className="actions">
          <button
            type="button"
            className="action"
            onClick={() => setFound(true)}
          >
            This is my roof
          </button>
        </div>
      </Screen>
    )
  return (
    <Screen
      title={
        editing
          ? 'How many panels are on your roof?'
          : `We found about ${exampleCount} panels. Is that right?`
      }
      tab="Your panels"
      house={
        <House
          solar
          callouts={[{ at: 'panels', value: String(count), label: 'Panels' }]}
        />
      }
      example="Example count. The Google roof check isn’t connected yet."
      progress={progress}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          finish({ type: 'count', count })
        }}
      >
        <Stepper
          label="Panels on your roof"
          unit="panels"
          icon="panels"
          min={1}
          max={200}
          value={count}
          onChange={(value) => dispatch({ type: 'count', count: value })}
        />
        <div className="actions">
          <button className="action">
            {editing ? 'Save and return' : 'Yes, continue'}
          </button>
          {!draft.bill?.hasSolar && (
            <button
              type="button"
              className="quiet"
              onClick={() => finish({ type: 'count', count: 0 })}
            >
              No panels
            </button>
          )}
        </div>
      </form>
    </Screen>
  )
}
