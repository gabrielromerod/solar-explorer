import { useQuery } from '@tanstack/react-query'
import {
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react'
import { billMonth } from '../../shared/contracts/bill'
import {
  addressPath,
  addressResult,
  confirmedCount,
  type Position,
} from '../../shared/contracts/home'
import { production, productionPath } from '../../shared/contracts/production'
import {
  roofPath,
  roofResult,
  type RoofResult,
} from '../../shared/contracts/roof'
import { monthOutput } from '../../shared/insights/solar'
import { planning } from '../../shared/rates/assumptions'
import { api } from '../api'
import { mapsKey } from '../maps/key'
import House from '../ui/House'
import Screen from '../ui/Screen'
import Stepper from '../ui/Stepper'
import { useStep } from './useStep'

const RoofMap = lazy(() => import('../maps/RoofMap'))

/** Each check uses one of the visitor's tries, so an answer is kept. */
const kept = { staleTime: Infinity, gcTime: Infinity, retry: false }

const monthIn = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(date).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' })

/** What to ask once the roof was checked, and why. */
function explain(roof: RoofResult | undefined, failure: string | undefined) {
  const ask = 'How many panels are on your roof?'
  const taken =
    roof && 'capturedOn' in roof && roof.capturedOn
      ? monthIn(roof.capturedOn, { month: 'long', year: 'numeric' })
      : undefined
  switch (roof?.status) {
    case 'found':
      return {
        title: `We found about ${roof.estimatedCount} panels. Is that right?`,
        intro: taken && `Estimated from a satellite picture from ${taken}.`,
      }
    case 'none-found':
      return {
        title: ask,
        intro: taken
          ? `We didn’t see any in a satellite picture from ${taken}. Newer panels won’t show.`
          : 'We didn’t see any in the satellite picture. Newer panels won’t show.',
      }
    case 'wrong-building':
      return {
        title: ask,
        intro:
          'We couldn’t match that spot to a building. Move the map, or count them yourself.',
      }
    case 'no-coverage':
      return {
        title: ask,
        intro:
          'We have no satellite check for that roof. Your solar contract lists the number.',
      }
    default:
      return {
        title: ask,
        intro: failure ?? 'Your solar contract lists the number.',
      }
  }
}

export default function Roof() {
  const { draft, dispatch, finish, editing, progress } = useStep('roof')
  const [mapFailed, setMapFailed] = useState(false)
  const [seen, setSeen] = useState(false)
  const pointed = useRef<Position>(null)
  const [confirmed, setConfirmed] = useState(draft.panelEstimate !== null)
  const [asked, setAsked] = useState(false)
  const { address, placeId } = draft
  // A saved home has only its place ID, and a location expires.
  const find = useQuery({
    ...kept,
    queryKey: ['address', address],
    queryFn: ({ signal }) =>
      api.request(addressPath, addressResult, {
        body: { address },
        signal,
      }),
    enabled: draft.center === null && placeId !== null,
  })
  const center = draft.center ?? find.data?.center ?? null
  const mapped = center !== null && mapsKey !== '' && !mapFailed
  const choosing = mapped && !confirmed

  const check = useQuery({
    ...kept,
    queryKey: ['roof', center],
    queryFn: ({ signal }) =>
      api.request(roofPath, roofResult, { body: { center }, signal }),
    enabled: asked && mapped,
  })
  const solar = useQuery({
    ...kept,
    queryKey: ['production', center],
    // One kilowatt, so changing the count doesn't ask again.
    queryFn: ({ signal }) =>
      api.request(productionPath, production, {
        body: {
          center,
          kilowatts: 1,
          ...planning.usualRoof,
        },
        signal,
      }),
    enabled: !choosing && center !== null,
  })

  const roof = check.data
  // Saved before the person answers, so a reload doesn't lose it.
  const found = asked && roof?.status === 'found' ? roof.estimatedCount : null
  const keep = useEffectEvent((count: number) => {
    if (draft.panelEstimate === null)
      dispatch({
        type: 'count',
        panels: {
          count: Math.min(count, 200),
          status: 'estimated',
          source: 'google',
        },
      })
  })
  useEffect(() => {
    if (found !== null) keep(found)
  }, [found, center])
  const checking = mapped && check.isFetching
  const picture =
    mapped && center ? (
      <Suspense fallback={<div className="stage" />}>
        <RoofMap
          center={center}
          onMove={(point) => {
            pointed.current = point
          }}
          onSeen={() => setSeen(true)}
          areas={
            confirmed ? (roof?.status === 'found' ? roof.areas : []) : undefined
          }
          onFail={() => setMapFailed(true)}
        />
      </Suspense>
    ) : (
      <House solar />
    )

  if (find.isFetching && !confirmed)
    return (
      <Screen
        title="Finding your home"
        tab="Your roof"
        intro={address}
        progress={progress}
        house={picture}
      >
        <div className="reading">
          <label htmlFor="finding">Opening the map</label>
          <progress id="finding" />
        </div>
      </Screen>
    )
  if (choosing || checking)
    return (
      <Screen
        title={checking ? 'Looking for your panels' : 'Is this your roof?'}
        tab="Your roof"
        intro={
          checking
            ? 'Google is checking a satellite picture of your roof.'
            : 'Drag the map until your roof is in the box. Arrow keys work too.'
        }
        progress={progress}
        house={picture}
      >
        {checking ? (
          <div className="reading">
            <label htmlFor="checking">Checking your roof</label>
            <progress id="checking" />
          </div>
        ) : (
          <div className="actions">
            <button
              type="button"
              className="action"
              disabled={!seen}
              onClick={() => {
                dispatch({ type: 'roof', center: pointed.current ?? center })
                setConfirmed(true)
                setAsked(true)
              }}
            >
              This is my roof
            </button>
            <button
              type="button"
              className="quiet"
              onClick={() => setConfirmed(true)}
            >
              Enter the number myself
            </button>
          </div>
        )}
      </Screen>
    )

  const { title, intro } = explain(roof, check.error?.message)
  const estimate = roof?.status === 'found' ? roof.estimatedCount : null
  const { panelEstimate } = draft
  const count = panelEstimate?.count || estimate
  const saved =
    !roof &&
    panelEstimate?.source === 'google' &&
    panelEstimate.status === 'estimated'
  const month = draft.bill && Number(billMonth(draft.bill).slice(5))
  const fromGoogle =
    panelEstimate?.source === 'google' ? panelEstimate.count : estimate
  /** The person agreed with Google's count, or gave their own. */
  const confirm = (count: number) =>
    confirmedCount(count, count === fromGoogle ? 'google' : 'user')
  return (
    <Screen
      title={saved ? 'Check your panel estimate' : title}
      tab="Your panels"
      intro={
        saved
          ? 'This is a saved estimate. Confirm only if you know the count.'
          : intro
      }
      house={picture}
      progress={progress}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (count) finish({ type: 'count', panels: confirm(count) })
        }}
      >
        <Stepper
          label="Panels on your roof"
          unit="panels"
          icon="panels"
          min={1}
          max={200}
          value={count}
          onChange={(value) =>
            dispatch({
              type: 'count',
              panels: { count: value, status: 'estimated', source: 'user' },
            })
          }
        />
        {solar.data && count && month && (
          <p>
            In a typical {monthIn(draft.bill!.endsOn, { month: 'long' })},{' '}
            {count} {count === 1 ? 'panel' : 'panels'} could make about{' '}
            <strong>
              {(
                Math.round(monthOutput(count, solar.data.monthly, month) / 10) *
                10
              ).toLocaleString('en-US')}{' '}
              kWh
            </strong>
            . <small>Estimated with PVWatts for a south-facing roof.</small>
          </p>
        )}
        <div className="actions">
          <button className="action">
            {editing
              ? 'Save and return'
              : roof?.status === 'found'
                ? 'Yes, continue'
                : 'Continue'}
          </button>
          {!draft.bill?.solar && (
            <button
              type="button"
              className="quiet"
              onClick={() =>
                finish({ type: 'count', panels: confirmedCount(0) })
              }
            >
              No panels
            </button>
          )}
          {mapped && (
            <button
              type="button"
              className="quiet"
              onClick={() => {
                setConfirmed(false)
                setAsked(false)
              }}
            >
              Check a different roof
            </button>
          )}
        </div>
      </form>
    </Screen>
  )
}
