import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import HomeAddress from './HomeAddress'
import { addressZip } from './address'
import {
  roofPath,
  roofRequest,
  roofResponse,
  type Position,
} from '../shared/contracts/solar'
import type { ConfirmedHome } from '../shared/contracts/profile'
const HomePin = lazy(() => import('./HomePin'))
export default function ConfirmHome({
  initial,
  back,
  done,
  fromFiles = false,
}: {
  initial: string
  back: () => void
  done: (location: ConfirmedHome) => void
  fromFiles?: boolean
}) {
  const [address, setAddress] = useState(initial)
  const [center, setCenter] = useState<Position>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  function finish(position?: Position) {
    done({
      address: address.trim(),
      zip: addressZip(address)!,
      center: position,
    })
  }
  async function locate() {
    const input = roofRequest.safeParse({ address })
    if (!input.success) {
      setError('Include street number, city, state and ZIP code.')
      return
    }
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError('')
    try {
      const response = await fetch(roofPath, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input.data),
        signal: controller.signal,
      })
      if (response.status === 400) {
        setError(
          'We couldn’t match this address. Check the street and ZIP code.',
        )
        return
      }
      if (!response.ok) throw Error()
      const match = roofResponse.parse(await response.json())
      if (match.zip !== addressZip(address)) {
        setError('The ZIP code doesn’t match this street. Check the address.')
        return
      }
      setCenter(match.center)
    } catch {
      if (!controller.signal.aborted)
        setError(
          'The map is unavailable. Try again or continue with your address.',
        )
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }
  if (center)
    return (
      <div className="confirmHome">
        <h2>Is this your home?</h2>
        <small>{address}</small>
        <Suspense fallback={<span role="status">Loading map…</span>}>
          <HomePin
            center={center}
            confirm={finish}
            skip={() => finish()}
            back={() => setCenter(undefined)}
          />
        </Suspense>
      </div>
    )
  return (
    <form
      className="intake"
      onSubmit={(e) => {
        e.preventDefault()
        if (!busy) void locate()
      }}
    >
      <h2>Where is your home?</h2>
      <fieldset disabled={busy}>
        <HomeAddress
          value={address}
          onChange={(value) => {
            setAddress(value)
            setError('')
          }}
          invalid={!!error}
        />
      </fieldset>
      {error && <div role="alert">{error}</div>}
      <div className="questionActions">
        <button type="button" onClick={back}>
          <span aria-hidden="true">←</span>
          {fromFiles ? 'Back to files' : 'Back'}
        </button>
        <button className="primary" disabled={busy}>
          {busy ? 'Finding home…' : 'Continue'}
          <span aria-hidden="true">→</span>
        </button>
      </div>
      {error && roofRequest.safeParse({ address }).success && (
        <button type="button" onClick={() => finish()}>
          Continue without map
        </button>
      )}
    </form>
  )
}
