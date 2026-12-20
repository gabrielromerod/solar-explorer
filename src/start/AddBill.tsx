import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { sampleHome, samplePath } from '../../shared/contracts/sample'
import { analysis, analysisPath } from '../../shared/contracts/analysis'
import { failures } from '../../shared/contracts/error'
import { timePrices } from '../../shared/rates/sce'
import { routes } from '../../shared/routes'
import { api, ApiFailure } from '../api'
import { billDates } from '../bill/describe'
import { BillProblem } from '../bill/problem'
import { digitalOnly, readBill } from '../bill/read'
import { reduceDraft } from '../draft/draft'
import { nextStep } from '../draft/steps'
import { useDraft } from '../draft/useDraft'
import { addToSavedHome } from '../homes/savedHomes'
import { useSession } from '../homes/useSession'
import House from '../ui/House'
import { partsOf } from '../ui/parts'
import Icon from '../ui/Icon'
import Screen from '../ui/Screen'
import { addingBill, stepRoute } from './useStep'

const { weekdayPeak, other } = timePrices['TOU-D-4-9PM'].summer
const extra = Math.round((weekdayPeak / other - 1) * 100)

export default function AddBill() {
  const [draft] = useDraft()
  const { account } = useSession()
  const { state } = useLocation()
  const adding = Boolean((state as typeof addingBill | null)?.adding)
  if (draft.sample && !adding)
    return <Navigate replace to={stepRoute[nextStep(draft)]} />
  if (account && !adding) return <Navigate replace to={routes.homes} />
  return draft.bill && !adding ? <ReturningGuest /> : <BillPicker />
}

function BillPicker() {
  const [draft, dispatch] = useDraft()
  const { account } = useSession()
  const navigate = useNavigate()
  const reading = useRef<AbortController>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [needsAccount, setNeedsAccount] = useState(false)
  useEffect(() => () => reading.current?.abort(), [])

  async function read(files?: File[]) {
    const controller = new AbortController()
    reading.current = controller
    setBusy(true)
    setProblem('')
    setNeedsAccount(false)
    try {
      if (!files) {
        const home = await api.request(samplePath, sampleHome, {
          method: 'POST',
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        dispatch({ type: 'sample', home })
        void navigate(routes.roof)
        return
      }
      const bill = await readBill(files, controller.signal)
      // The server decides whether this visitor can analyze another bill.
      await api.request(analysisPath, analysis, {
        body: { bill, earlierBills: [] },
        signal: controller.signal,
      })
      const home = account && (await addToSavedHome(bill, controller.signal))
      if (controller.signal.aborted) return
      const action = home
        ? ({ type: 'open', home, bill } as const)
        : ({ type: 'bill', bill } as const)
      dispatch(action)
      void navigate(stepRoute[nextStep(reduceDraft(draft, action))])
    } catch (error) {
      if (controller.signal.aborted) return
      setProblem(
        error instanceof BillProblem || error instanceof ApiFailure
          ? error.message
          : failures.unexpected.message,
      )
      setNeedsAccount(
        error instanceof ApiFailure && error.code === 'guest_limit',
      )
      setBusy(false)
    }
  }

  return (
    <Screen
      tab="Add your SCE bill"
      title="Find out why your electric bill is so high"
      intro="Add your Southern California Edison bill to see what drives the cost and what to change."
      house={
        <House evening solar car battery>
          <p className="offer">
            <span className="lead">Up to</span>{' '}
            <span className="number">{extra}</span>
            <span className="unit">
              %<span>more</span>
            </span>{' '}
            <span className="terms">
              for power from 4 to 9 pm on summer weekdays, on SCE’s 4–9 pm plan
            </span>
          </p>
        </House>
      }
    >
      {busy ? (
        <div className="reading">
          <label htmlFor="reading">Reading your bill</label>
          <progress id="reading" />
          <button
            type="button"
            className="quiet"
            onClick={() => {
              reading.current?.abort()
              setBusy(false)
            }}
          >
            Cancel
          </button>
        </div>
      ) : (
        <label className="action file">
          <Icon name="upload" />
          {digitalOnly ? 'Choose an SCE PDF' : 'Choose a PDF or photo'}
          <input
            type="file"
            accept={
              digitalOnly
                ? 'application/pdf'
                : 'application/pdf,image/jpeg,image/png'
            }
            multiple={!digitalOnly}
            aria-describedby="reader"
            onChange={(event) => {
              const files = [...(event.currentTarget.files ?? [])]
              event.currentTarget.value = ''
              if (files.length) void read(files)
            }}
          />
        </label>
      )}
      <p role="alert" className="problem">
        {needsAccount ? <Link to={routes.signIn}>{problem}</Link> : problem}
      </p>
      {!busy && (
        <button className="quiet" type="button" onClick={() => void read()}>
          Try a sample bill
        </button>
      )}
      {!needsAccount && !account && (
        <p>Your first bill is free. You don’t need an account.</p>
      )}
      <p className="hint" id="reader">
        {digitalOnly
          ? 'Use a digital PDF under 1 MB, up to 10 pages. Your device reads it.'
          : 'Photos and scanned PDFs are read by Meta. Other PDFs are read on your device.'}{' '}
        We never store the file.
      </p>
    </Screen>
  )
}

function ReturningGuest() {
  const [draft, dispatch] = useDraft()
  const dialog = useRef<HTMLDialogElement>(null)
  const address = draft.address ?? draft.bill?.address
  return (
    <Screen
      title="Your last analysis is still here"
      intro={address}
      house={<House evening {...partsOf(draft)} />}
    >
      {draft.bill && <p>SCE bill for {billDates(draft.bill)}</p>}
      <div className="actions">
        <Link className="action" to={stepRoute[nextStep(draft)]}>
          Continue
        </Link>
        <Link className="quiet" to={routes.signIn}>
          Save this home
        </Link>
        <button
          type="button"
          className="quiet"
          onClick={() => dialog.current?.showModal()}
        >
          Start over
        </button>
      </div>
      <dialog ref={dialog} aria-labelledby="startOver">
        <h2 id="startOver">Start over?</h2>
        <p>
          This removes your bill and answers from this browser. Adding a
          different bill needs a free account.
        </p>
        <div className="actions">
          <button
            type="button"
            className="action"
            onClick={() => dispatch({ type: 'reset' })}
          >
            Start over
          </button>
          <button
            type="button"
            className="quiet"
            onClick={() => dialog.current?.close()}
          >
            Keep my analysis
          </button>
        </div>
      </dialog>
    </Screen>
  )
}
