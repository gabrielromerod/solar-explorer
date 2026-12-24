import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import {
  addressPath,
  addressRequest,
  addressResult,
} from '../../shared/contracts/home'
import { parseRequest } from '../../shared/contracts/error'
import { api, userMessage } from '../api'
import { samePlace } from '../homes/samePlace'
import { mapsKey } from '../maps/key'
import AddressField from '../maps/AddressField'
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
  const onBill = draft.bill?.address ?? ''
  const typing = draft.typedAddress !== null || !onBill
  const address = typing ? (draft.typedAddress ?? '') : onBill
  const moves =
    draft.panelEstimate !== null &&
    draft.address !== null &&
    address.trim() !== '' &&
    !samePlace(draft.address, address)

  const lookup = useMutation({
    mutationFn: (text: string) =>
      api.request(addressPath, addressResult, {
        body: parseRequest(addressRequest, { address: text }),
      }),
  })
  const { data: found, error } = lookup
  // A bill from SCE is better proof than the map, so only a typed one is checked.
  const outside = typing && found?.inSceArea === false

  function change(text: string | null) {
    lookup.reset()
    dispatch({ type: 'type-address', text })
  }
  function submit() {
    // Nothing to look up when the home and its place are the same as before.
    if (draft.address && draft.placeId && samePlace(draft.address, address))
      finish({ type: 'keep-address' })
    else if (!mapsKey) finish({ type: 'address', address })
    else if (found) finish({ type: 'address', address: found.address, found })
    else
      lookup.mutate(address, {
        onSuccess: (home) => {
          if (typing && !home.inSceArea) return
          finish({
            type: 'address',
            address: typing ? home.address : address,
            found: home,
          })
        },
      })
  }

  return (
    <Screen
      title={typing ? 'Where is your home?' : 'Is this your address?'}
      intro={
        draft.sample ? (
          'We’ll use your roof with the sample bill. Upload your own bill for a personal report.'
        ) : typing ? (
          mapsKey ? (
            'The address finds your roof and the weather your panels get.'
          ) : (
            'Use your service address to group bills for this home.'
          )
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
          if (!lookup.isPending) submit()
        }}
      >
        {typing && <AddressField value={address} onChange={change} />}
        {!draft.bill?.solar && (
          <Choices
            legend="Do you have solar panels?"
            hint="Your bill doesn’t show any."
            options={panelAnswers}
            value={draft.hasPanels}
            onChange={(hasPanels) => {
              setRemoved(hasPanels === 'no' && draft.panelEstimate !== null)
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
        <p role="alert" className="problem">
          {error && userMessage(error)}
          {outside &&
            (onBill
              ? 'SCE may not serve this address. Check it, or use the one on your bill.'
              : 'SCE may not serve this address. Check it before you continue.')}
        </p>
        <div className="actions">
          <button className="action" disabled={lookup.isPending}>
            {lookup.isPending
              ? 'Finding your home…'
              : outside
                ? 'Use it anyway'
                : error
                  ? 'Try again'
                  : editing
                    ? 'Save and return'
                    : typing
                      ? 'Use this address'
                      : 'Yes, continue'}
          </button>
          {error && (
            <button
              type="button"
              className="quiet"
              onClick={(event) => {
                if (event.currentTarget.form?.reportValidity())
                  finish({ type: 'address', address })
              }}
            >
              Continue without a map
            </button>
          )}
          {typing ? (
            onBill && (
              <button
                type="button"
                className="quiet"
                onClick={() => change(null)}
              >
                Use the address on my bill
              </button>
            )
          ) : (
            <button type="button" className="quiet" onClick={() => change('')}>
              Use a different address
            </button>
          )}
        </div>
      </form>
    </Screen>
  )
}
