import { useState } from 'react'
import { sameAddress } from '../draft/draft'
import Choices from '../ui/Choices'
import House from '../ui/House'
import { partsOf } from '../ui/parts'
import Screen from '../ui/Screen'
import { useStep } from './useStep'

const panelAnswers = [
  ['yes', 'Yes'],
  ['no', 'No'],
  ['unsure', 'Not sure'],
] as const

export default function Address() {
  const { draft, dispatch, finish, editing, progress } = useStep('address')
  const [removed, setRemoved] = useState(false)
  const onBill = draft.bill?.facts.address ?? ''
  const typing = draft.typedAddress !== null || !onBill
  const address = typing ? (draft.typedAddress ?? '') : onBill
  const moves =
    draft.panelCount !== null &&
    draft.address !== null &&
    address.trim() !== '' &&
    !sameAddress(draft.address, address)

  return (
    <Screen
      title={typing ? 'Where is your home?' : 'Is this your address?'}
      intro={
        typing ? (
          'The address finds your roof and the weather your panels get.'
        ) : (
          <strong>{onBill}</strong>
        )
      }
      progress={progress}
      house={<House {...partsOf(draft)} />}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          finish({ type: 'address', address })
        }}
      >
        {typing && (
          <div className="field">
            <label htmlFor="address">Home address</label>
            <input
              id="address"
              name="address"
              autoComplete="street-address"
              required
              minLength={8}
              maxLength={200}
              value={address}
              onChange={(event) =>
                dispatch({
                  type: 'type-address',
                  text: event.currentTarget.value,
                })
              }
            />
          </div>
        )}
        {!draft.bill?.hasSolar && (
          <Choices
            legend="Do you have solar panels?"
            hint="Your bill doesn’t show any."
            options={panelAnswers}
            value={draft.hasPanels}
            onChange={(hasPanels) => {
              setRemoved(hasPanels === 'no' && draft.panelCount !== null)
              dispatch({ type: 'panels', hasPanels })
            }}
          />
        )}
        <p role="status" className="hint">
          {removed
            ? 'Your panel count and solar approval date were removed.'
            : moves
              ? 'A new address clears your panel count. You’ll check the roof again.'
              : ''}
        </p>
        <div className="actions">
          <button className="action">
            {editing
              ? 'Save and return'
              : typing
                ? 'Use this address'
                : 'Yes, continue'}
          </button>
          {typing ? (
            onBill && (
              <button
                type="button"
                className="quiet"
                onClick={() => dispatch({ type: 'type-address', text: null })}
              >
                Use the address on my bill
              </button>
            )
          ) : (
            <button
              type="button"
              className="quiet"
              onClick={() => dispatch({ type: 'type-address', text: '' })}
            >
              Use a different address
            </button>
          )}
        </div>
      </form>
    </Screen>
  )
}
