import { billSchedules } from './timeOfUse'
import { Navigate, useNavigationType, useNavigate } from 'react-router'
import { paths, type Stage } from '../shared/routes'
import ConfirmHome from './ConfirmHome'
import { billAddress, addressZip, matchesHome } from './address'
import { resolveBills, type Question } from './billQuestions'
import BillList from './BillList'
import BillQuestion from './BillQuestion'
import RateReveal from './RateReveal'
import Icon from './Icon'
import { pdfSizeError, inspectBill, type BillFile } from './billFiles.ts'
import PowerPlan, { type Load } from './PowerPlan.tsx'
import {
  readerSettings,
  extractPath,
  type Home,
} from '../shared/contracts/bill'
import HomeIntake, { type BillMode } from './HomeIntake'
import { useSessionRefresh } from './useSessionRefresh'
import type {
  Profile,
  Preferences,
  SavedSolar,
  ConfirmedHome,
} from '../shared/contracts/profile'
import Account from './Account'
import { readBills } from './readBill'
import SolarPlan from './SolarPlan.tsx'
import { useState, useEffect, useEffectEvent, useRef } from 'react'
import Neighborhood from './Neighborhood.tsx'
import EVPlan from './EVPlan.tsx'
import { defaults, estimateCharging, levels } from './charging.ts'
import EnergyReport from './EnergyReport.tsx'

const copyrightYear = new Date().getFullYear()
const goals = [
  { id: 'lower', label: 'Lower my bill' },
  { id: 'ev', label: 'Plan electric car charging at home' },
  { id: 'solar', label: 'Check my roof for solar' },
  { id: 'outage', label: 'Keep essentials running during an outage' },
] as const
const appliances = ['air conditioner', 'dryer', 'dishwasher', 'pool pump']
function SolarMark() {
  return (
    <svg className="solarMark" aria-hidden="true" viewBox="0 0 40 40">
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      >
        <path d="M20 3v4M7 8l3 3M33 8l-3 3M2 19l4 1M38 19l-4 1" />
        <path d="M3 27h34M8 32h24M15 37h10" stroke="var(--on-dark)" />
      </g>
      <path d="M9 23a11 11 0 0 1 22 0Z" fill="currentColor" />
    </svg>
  )
}
export default function App({ stage }: { stage: Stage }) {
  const navigate = useNavigate()
  function go(next: Stage) {
    void navigate(paths[next], {
      replace: stage === 'reading' || next === stage,
    })
  }
  const [plan, updatePlan] = useState(defaults)
  const [solarOrigin, setSolarOrigin] = useState<
    'report' | 'welcome' | 'grid' | 'ev'
  >('welcome')
  const [devices, setDevices] = useState<Record<'grid' | 'outage', Load[]>>({
    grid: [],
    outage: [],
  })
  const [cloudAvailable, setCloudAvailable] = useState(false)
  const [useCloud, setUseCloud] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    fetch(extractPath, { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => setCloudAvailable(readerSettings.parse(data).cloud))
      .catch(() => {})
    return () => controller.abort()
  }, [])
  const [homes, setHomes] = useState<Home[]>([])
  const [drafts, setDrafts] = useState<Partial<Home>[]>([{}])
  const [profile, setProfile] = useState<Profile | null>(null)
  const signedIn = !!profile
  const [account, setAccount] = useState<'home' | 'review' | 'report' | null>(
    null,
  )
  const [billMode, setBillMode] = useState<BillMode>('new')
  const adding = billMode === 'add'
  const editing = billMode === 'edit' || billMode === 'prices'
  const retainedBills = editing ? homes.slice(0, -1) : adding ? homes : []
  const home = homes.at(-1)
  const fromReport = !!home

  function completeSignIn(next: Profile) {
    setProfile(next)
    if (!account || account === 'home') return
    setAccount(null)
    if (account === 'report') addMonth()
    else go('reading')
  }
  useSessionRefresh((next: Profile | null) => {
    if (!profile && next) return completeSignIn(next)
    if (profile && next?.owner !== profile.owner) {
      setAccount(null)
      reset()
    }
    setProfile(next)
  })
  function addMonth() {
    setUseCloud(false)
    setBillMode('add')
    setFiles([])
    setFileError('')
    go('start')
  }
  const [confirmed, setConfirmed] = useState<ConfirmedHome>()
  const [savedEstimate, setSavedEstimate] = useState<SavedSolar>()
  const [solarDraft, setSolarDraft] = useState<SavedSolar>()
  const [solarLocation, setSolarLocation] = useState<ConfirmedHome>()
  const [lowerFirst, setLowerFirst] = useState(false)
  function chooseGoal(id: (typeof goals)[number]['id']) {
    setFileError('')
    if (id === 'lower') {
      setTiming('')
      setLowerFirst(true)
      go(fromReport ? 'appliance' : 'start')
    } else if (id === 'solar') openSolar(returnTo)
    else go(id)
  }
  const returnTo = fromReport ? 'report' : 'welcome'
  const knownHome = confirmed ?? profile?.data.home
  const solarHome =
    home && !matchesHome(home, knownHome) ? undefined : knownHome
  function openSolar(origin: 'report' | 'welcome' | 'grid' | 'ev') {
    setSavedEstimate(undefined)
    setSolarOrigin(origin)
    setSolarLocation(solarHome)
    go(solarHome ? 'solar' : 'solarHome')
  }
  const isReport =
    stage === 'report' ||
    stage === 'ev' ||
    stage === 'solar' ||
    stage === 'grid' ||
    stage === 'outage'
  const inForm = [
    'solarHome',
    'confirmHome',
    'question',
    'manual',
    'goal',
    'appliance',
    'hours',
    'timing',
  ].includes(stage)
  const screen = inForm ? 2 : stage === 'report' ? 3 : 1
  const [dragging, setDragging] = useState(false)
  const batch = useRef(0)
  const [checking, setChecking] = useState(false)
  const [fileError, setFileError] = useState('')
  const [files, setFiles] = useState<BillFile[]>([])
  const [hours, setHours] = useState(1)
  const [device, setDevice] = useState(appliances[0]!)
  const [timing, setTiming] = useState('')
  const charging =
    stage === 'solar' && solarOrigin === 'ev'
      ? estimateCharging(plan)
      : undefined
  const picker = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [info, setInfo] = useState<'About' | 'Privacy'>('About')
  function showInfo(topic: typeof info) {
    setInfo(topic)
    dialog.current?.showModal()
  }
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    panel.current?.focus({ preventScroll: true })
  }, [stage])
  const [question, setQuestion] = useState<Question>()
  function finishBills(records: Home[]) {
    setHomes(
      [...retainedBills, ...records].sort((a, b) =>
        a.month.localeCompare(b.month),
      ),
    )

    setFiles([])
    setDrafts([{}])
    setQuestion(undefined)
    setBillMode('new')
    go(billMode === 'new' && lowerFirst ? 'appliance' : 'report')
  }
  function acceptReadings(records: Partial<Home>[], location = knownHome) {
    if (records[0] && !matchesHome(records[0], location)) {
      setDrafts(records)
      go('confirmHome')
      return
    }

    const result = resolveBills(records, retainedBills)
    if ('homes' in result) {
      finishBills(result.homes)
      return
    }
    setDrafts(records)
    setQuestion(result.question)
    go('question')
  }
  const onRead = useEffectEvent((data: Partial<Home>[]) => {
    acceptReadings(
      data.map((row) => ({
        ...row,
        rate: row.rate?.trim() || undefined,
        zip:
          row.zip ||
          addressZip(row.address) ||
          (adding ? home?.zip : undefined),
        provider: row.provider || (adding ? home?.provider : '') || '',
        address:
          row.address ||
          (adding && (!row.zip || row.zip === home?.zip)
            ? home?.address
            : '') ||
          '',
      })),
    )
  })
  const navigationType = useNavigationType()
  const reading =
    stage === 'reading' && navigationType !== 'POP' && files.length > 0
  const onReadFailure = useEffectEvent(() => {
    setFileError('Couldn’t read your bill. Try again or enter your usage.')
    go('review')
  })
  useEffect(() => {
    if (!reading) return
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    Promise.all([
      readBills(files, controller.signal, useCloud),
      new Promise(
        (resolve) =>
          (timer = setTimeout(
            resolve,
            matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1800,
          )),
      ),
    ])
      .then(([data]) => {
        if (!controller.signal.aborted) onRead(data)
      })
      .catch(() => {
        if (controller.signal.aborted) return
        onReadFailure()
      })
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [reading, files, useCloud])
  function reset(next: Stage = 'welcome') {
    setDevices({ grid: [], outage: [] })
    updatePlan(defaults)
    batch.current++
    setChecking(false)
    setFileError('')
    setUseCloud(false)
    setFiles([])
    setHomes([])
    setQuestion(undefined)
    setConfirmed(undefined)
    setSolarLocation(undefined)
    setSavedEstimate(undefined)
    setSolarDraft(undefined)
    setLowerFirst(false)
    setDrafts([{}])
    setBillMode('new')

    setTiming('')
    setHours(1)
    setDevice(appliances[0]!)
    setSolarOrigin('welcome')
    go(next)
  }
  async function select(list: FileList | null) {
    if (!list?.length || checking) return
    setUseCloud(false)
    const items = Array.from(list)
    const id = ++batch.current
    const next = stage === 'review' ? [...files] : []
    if (
      stage === 'start' &&
      items.every(
        (file) => file.type === 'application/pdf' && file.size >= 1000000,
      )
    ) {
      setFileError(pdfSizeError)
      return
    }
    setChecking(true)
    setFileError('')
    go('review')
    const failures = new Set<string>()
    let photoCount = next.filter(
      (item) => item.file.type !== 'application/pdf',
    ).length
    for (const file of items) {
      const result = await inspectBill(file)
      if (id !== batch.current) return
      if (typeof result === 'string') failures.add(result)
      else if (file.type !== 'application/pdf' && ++photoCount > 10)
        failures.add('Select up to 10 photos.')
      else next.push(result)
    }
    setFiles(next)
    setFileError([...failures].join(' '))
    if (!next.length && stage === 'start') go('start')
    setChecking(false)
  }
  const pick = () => picker.current?.click()
  const uploadBackLabel = adding ? 'Back to report' : 'Back to goals'
  const start = (
    <button
      className="link"
      onClick={() => {
        if (!adding) {
          reset()
          return
        }
        batch.current++
        setFiles([])
        setChecking(false)
        setBillMode('new')
        go('report')
      }}
    >
      {adding ? 'Cancel' : 'Start over'}
    </button>
  )
  const manual = (
    <button
      className="link"
      onClick={() => {
        setDrafts([
          adding && home
            ? {
                zip: home.zip,
                provider: home.provider,
                address: home.address,
                rate: home.rate,
              }
            : knownHome
              ? { address: knownHome.address, zip: knownHome.zip }
              : {},
        ])
        go('manual')
      }}
    >
      {stage === 'start' ? 'Start without a bill' : 'Enter usage manually'}
    </button>
  )
  const back = (
    <button className="secondary reportOnly" onClick={() => go('report')}>
      View my bill summary
    </button>
  )
  const selectionUnit = files.every((item) => item.pages === undefined)
    ? 'photo'
    : 'file'
  const pdfCount = files.filter((f) => f.pages !== undefined).length
  const needsAccount =
    !signedIn && pdfCount + Number(files.length > pdfCount) > 1
  const routine = timing ? { device, hours, timing } : undefined
  const chargingBill = home ?? profile?.data.report?.bills.at(-1)
  const schedules = billSchedules(chargingBill)
  const rates = plan.rates ?? schedules[0]
  const solar = profile?.data.solar
  const matchingSolar =
    solar && chargingBill && matchesHome(chargingBill, solar.home)
      ? solar
      : undefined
  const current: Partial<Preferences> = {
    solar: stage === 'solar' ? solarDraft : undefined,
    home: stage === 'solar' ? solarLocation : solarHome,
    report: home && stage !== 'solar' ? { bills: homes, routine } : undefined,
    ev:
      stage === 'ev' && typeof estimateCharging(plan) !== 'string'
        ? {
            ...plan,
            rates,
            level: plan.level.name,
          }
        : undefined,
  }
  function restoreReport() {
    const saved = profile?.data.report
    if (!saved) return
    reset('report')
    setHomes(saved.bills)
    if (saved.routine) {
      setDevice(saved.routine.device)
      setHours(saved.routine.hours)
      setTiming(saved.routine.timing)
    }
    setAccount(null)
  }
  function restoreEV() {
    const saved = profile?.data.ev
    if (!saved) return
    updatePlan({ ...saved, level: levels.find((l) => l.name === saved.level)! })

    setAccount(null)
    go('ev')
  }
  if (
    !home &&
    ['report', 'goal', 'appliance', 'hours', 'timing'].includes(stage)
  )
    return <Navigate replace to={paths.welcome} />
  if (stage === 'solar' && !solarLocation)
    return <Navigate replace to={paths.solarHome} />
  if (stage === 'reading' && !reading)
    return <Navigate replace to={files.length ? paths.review : paths.start} />
  if (
    (stage === 'review' && !checking && !files.length && !fileError) ||
    (stage === 'question' && !question) ||
    (stage === 'confirmHome' && !files.length)
  )
    return <Navigate replace to={paths.start} />
  return (
    <>
      <header>
        <button className="logo" onClick={() => reset()}>
          <SolarMark />
          Solar Explorer
        </button>
        <div className="headerActions">
          {stage === 'ev' && (
            <button
              className="evBack"
              aria-label={
                fromReport ? 'Back to energy report' : 'Back to goals'
              }
              onClick={() => go(returnTo)}
            >
              <span aria-hidden="true">←</span>
              <span className="backText">
                {fromReport ? 'Energy report' : 'Goals'}
              </span>
            </button>
          )}
          <button onClick={() => setAccount('home')}>
            <Icon type="account" />
            {signedIn ? 'My profile' : 'Sign in'}
          </button>
        </div>
      </header>
      {account && (
        <Account
          profile={profile}
          current={current}
          openSolar={() => {
            const saved = profile?.data.solar
            if (!saved) return
            setSavedEstimate(saved)
            setSolarLocation(saved.home)
            setSolarOrigin(returnTo)
            setAccount(null)
            go('solar')
          }}
          openEV={restoreEV}
          openReport={restoreReport}
          cancel={() => {
            setSolarDraft(undefined)
            setAccount(null)
          }}
          update={(next) => {
            setProfile(next)
            if (!next) {
              setAccount(null)
              reset()
            }
          }}
          signedIn={completeSignIn}
        />
      )}
      <dialog ref={dialog} aria-labelledby="info-heading">
        <button
          className="x"
          aria-label="Close"
          onClick={() => dialog.current?.close()}
        >
          ×
        </button>
        <h2 id="info-heading">{info}</h2>
        {info === 'Privacy' ? (
          <p>
            Your account stores the home, report, solar estimate and EV settings
            you save. You can remove them in My profile. Digital PDFs are read
            in this browser by default. If you select OpenAI extraction, your
            files go to OpenAI. Photos and scanned pages go to the server for
            text recognition. As you type, Esri receives address searches.
            Continuing from the address form sends your address to the U.S.
            Census Bureau and requests map tiles from Esri. PVWatts receives
            coordinates and system settings. Choosing Estimate panel count sends
            the captured roof image to OpenAI.
          </p>
        ) : (
          <p>
            Solar Explorer helps you compare electricity rates, home charging
            and rooftop solar. Solar estimates use PVWatts V8.
          </p>
        )}
      </dialog>
      {(!isReport || stage === 'report') && (
        <ol className="billSteps" aria-label="Progress">
          {(stage === 'solarHome'
            ? ['Goal', 'Home', 'Solar estimate']
            : ['Your bill', 'Questions', 'Report']
          ).map((name, index) => (
            <li
              key={name}
              aria-current={screen === index + 1 ? 'step' : undefined}
              data-done={screen > index + 1}
            >
              <span>{screen > index + 1 ? '✓' : index + 1}</span>
              {name}
            </li>
          ))}
        </ol>
      )}
      <main className={isReport ? 'report' : inForm ? 'billForm' : 'journey'}>
        {inForm && <h1>Your energy details</h1>}
        {!isReport && !inForm && (
          <div className="intro">
            <h1>
              Your electricity
              <br />
              bill, <em>explained.</em>
            </h1>
            <p>See where your money goes. No account needed for one bill.</p>
            <Neighborhood />
          </div>
        )}
        <input
          type="file"
          hidden
          ref={picker}
          accept=".pdf,.jpg,.jpeg,.png"
          multiple
          onChange={(e) => {
            select(e.target.files)
            e.target.value = ''
          }}
        />
        <input
          type="file"
          hidden
          ref={camera}
          capture="environment"
          accept="image/jpeg,image/png"
          onChange={(e) => {
            select(e.target.files)
            e.target.value = ''
          }}
        />
        <section
          key={stage}
          className={
            stage === 'review'
              ? 'reviewPanel'
              : !isReport
                ? 'entryPanel'
                : undefined
          }
          tabIndex={-1}
          ref={panel}
        >
          {(stage === 'welcome' || stage === 'goal') && (
            <>
              {stage === 'goal' && home && (
                <small className="billFound">
                  {home.month} · {home.kwh} kWh · ${home.cost.toFixed(2)}
                </small>
              )}
              <h2>What do you want to do?</h2>
              {stage === 'welcome' && profile?.data.report && (
                <button className="secondary" onClick={restoreReport}>
                  Open saved report →
                </button>
              )}
              <div className="goalList">
                {goals.map(({ id, label }) => (
                  <button key={id} onClick={() => chooseGoal(id)}>
                    {label}
                    <span aria-hidden="true">→</span>
                  </button>
                ))}
              </div>
              <button
                className="secondary reportOnly"
                onClick={() => {
                  setLowerFirst(false)
                  go(stage === 'goal' ? 'report' : 'start')
                }}
              >
                {stage === 'goal' ? 'Back to my report' : 'Just review my bill'}
              </button>
            </>
          )}
          {(stage === 'grid' || stage === 'outage') && (
            <PowerPlan
              items={devices[stage]}
              setItems={(items) => setDevices({ ...devices, [stage]: items })}
              outage={stage === 'outage'}
              back={() => go(returnTo)}
              backLabel={fromReport ? 'Back to report' : 'Back to goals'}
              solar={() => openSolar('grid')}
            />
          )}
          {stage === 'solarHome' && (
            <ConfirmHome
              initial={
                solarLocation?.address ?? billAddress(home?.address, home?.zip)
              }
              back={() => go(solarLocation ? 'solar' : solarOrigin)}
              done={(location) => {
                setSolarLocation(location)
                if (!home || matchesHome(home, location)) setConfirmed(location)
                go('solar')
              }}
            />
          )}
          {stage === 'solar' && solarLocation && (
            <SolarPlan
              key={savedEstimate ? 'saved' : 'new'}
              initial={savedEstimate}
              saveEstimate={(value) => {
                setSolarDraft(value)
                setAccount('home')
              }}
              confirmed={solarLocation}
              changeLocation={() => {
                setSavedEstimate(undefined)
                go('solarHome')
              }}
              cloudAvailable={
                cloudAvailable && (signedIn || import.meta.env.DEV)
              }
              evMonthly={
                typeof charging === 'object' ? charging.monthlyGrid : undefined
              }
              readings={homes.filter((item) =>
                matchesHome(item, solarLocation),
              )}
              returnLabel={
                solarOrigin === 'ev'
                  ? 'charging'
                  : solarOrigin === 'grid'
                    ? 'grid plan'
                    : solarOrigin === 'report'
                      ? 'report'
                      : 'home'
              }
              close={() => go(solarOrigin)}
              simulate={
                import.meta.env.DEV && location.search.includes('retry=1')
              }
            />
          )}
          {stage === 'start' && (
            <>
              <button
                className="uploadBack"
                aria-label={uploadBackLabel}
                title={uploadBackLabel}
                onClick={() => {
                  if (adding) {
                    setBillMode('new')
                    go('report')
                  } else {
                    setFileError('')

                    go('welcome')
                  }
                }}
              >
                <Icon type="back" />
              </button>
              <button
                className="drop"
                data-dragging={dragging}
                onClick={pick}
                aria-labelledby="uploadLabel"
                aria-describedby="billFormats"
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragging(true)
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragging(false)
                  select(e.dataTransfer.files)
                }}
              >
                <span className="desktopDropHint" aria-hidden="true">
                  Drag your bill here or
                </span>
                <span id="uploadLabel" className="primary">
                  <Icon type="upload" />
                  {dragging ? 'Drop your bill here' : 'Upload your bill'}
                </span>
                <small
                  id="billFormats"
                  aria-live="polite"
                  className={fileError ? 'fileWarning' : undefined}
                >
                  {fileError || 'PDF under 1 MB · JPG/PNG · 10 pages per PDF'}
                </small>
              </button>
              <button
                className="secondary cameraAction"
                onClick={() => camera.current?.click()}
              >
                <Icon type="camera" /> Take a photo
              </button>
              {manual}
            </>
          )}
          {stage === 'review' && (
            <>
              <div className="reviewHeading">
                <h2 aria-live="polite">
                  {checking
                    ? 'Checking files…'
                    : files.length
                      ? `${files.length} ${selectionUnit}${files.length === 1 ? '' : 's'} selected`
                      : 'Choose your bill'}
                </h2>
                <button disabled={checking} onClick={pick}>
                  + Add files
                </button>
              </div>
              <div
                className="files"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  select(e.dataTransfer.files)
                }}
              >
                {fileError && <div role="alert">{fileError}</div>}
                <BillList
                  files={files}
                  checking={checking}
                  remove={(item) => {
                    if (files.length === 1) {
                      setFiles([])
                      setFileError('')
                      go('start')
                    } else setFiles(files.filter((f) => f !== item))
                  }}
                />
              </div>
              {fileError && fileError !== pdfSizeError && manual}
              {cloudAvailable &&
                (signedIn || import.meta.env.DEV) &&
                files.length > 0 && (
                  <label className="choice">
                    <input
                      type="checkbox"
                      checked={useCloud}
                      onChange={(e) => setUseCloud(e.target.checked)}
                    />
                    Send these bills to OpenAI for extraction
                  </label>
                )}
              <div className="reviewActions">
                <button
                  className="primary"
                  disabled={!files.length || checking}
                  onClick={() => {
                    if (needsAccount) {
                      setAccount('review')
                    } else go('reading')
                  }}
                >
                  {needsAccount ? 'Sign in to continue' : 'Analyze bill'}
                </button>
                {start}
              </div>
            </>
          )}
          {stage === 'confirmHome' && (
            <ConfirmHome
              fromFiles
              initial={
                billAddress(drafts[0]?.address, drafts[0]?.zip) ||
                (!drafts[0]?.zip || drafts[0]?.zip === knownHome?.zip
                  ? knownHome?.address
                  : '') ||
                ''
              }
              back={() => go('review')}
              done={(location) => {
                setConfirmed(location)
                acceptReadings(
                  drafts.map((row, i) =>
                    i === 0 ||
                    (!row.address && (!row.zip || row.zip === location.zip))
                      ? { ...row, address: location.address, zip: location.zip }
                      : row,
                  ),
                  location,
                )
              }}
            />
          )}
          {stage === 'question' && question && (
            <BillQuestion
              key={question.index + question.field}
              records={drafts}
              question={question}
              answer={acceptReadings}
              back={() => go('review')}
            />
          )}
          {stage === 'manual' && (
            <HomeIntake
              savedHome={knownHome}
              mode={billMode}
              current={drafts[0] ?? {}}
              existingMonths={retainedBills.map((item) => item.month)}
              back={() => {
                if (editing) setBillMode('new')
                go(editing ? 'report' : 'start')
              }}
              done={(bill, location) => {
                setConfirmed(location)
                finishBills([bill])
              }}
            />
          )}
          {stage === 'reading' && (
            <div role="status">
              <div className="billScan" aria-hidden="true">
                <SolarMark />
                <i />
                <i />
                <i />
              </div>
              <h2>Reading your bill</h2>
              <p>Checking your usage and rates…</p>
              <div>{start}</div>
            </div>
          )}
          {stage === 'ev' && (
            <EVPlan
              onSolar={() => openSolar('ev')}
              plan={plan}
              update={updatePlan}
              rates={rates}
              schedules={schedules}
              bill={chargingBill}
              solar={matchingSolar}
              save={() => setAccount('home')}
            />
          )}
          {stage === 'report' && home && (
            <EnergyReport
              key={home.month}
              onEV={(rates) => {
                updatePlan({ ...plan, rates })
                go('ev')
              }}
              home={home}
              edit={(prices = false) => {
                setBillMode(prices ? 'prices' : 'edit')
                setDrafts([home])
                go('manual')
              }}
              bills={homes}
              removeBill={(month) =>
                setHomes(homes.filter((b) => b.month !== month))
              }
              onBill={() => (signedIn ? addMonth() : setAccount('report'))}
              onSave={() => setAccount('home')}
              onPersonalize={() => go('goal')}
              onReset={() => reset()}
              routine={routine}
            />
          )}
          {stage === 'appliance' && (
            <>
              <h2>What runs most at home?</h2>
              <div className="goalList">
                {appliances.map((name) => (
                  <button
                    key={name}
                    onClick={() => {
                      setDevice(name)
                      setHours(1)
                      go('hours')
                    }}
                  >
                    {name[0]?.toUpperCase()}
                    {name.slice(1)}
                    <span aria-hidden="true">→</span>
                  </button>
                ))}
                <button
                  onClick={() => {
                    go('grid')
                  }}
                >
                  Check another appliance<span aria-hidden="true">→</span>
                </button>
              </div>
              <button onClick={() => go('goal')}>← Other goals</button>
              {back}
            </>
          )}
          {stage === 'hours' && (
            <>
              <small>Your {device}</small>
              <h2>How long does it run on a typical day?</h2>
              <label>
                {hours} {hours === 1 ? 'hour' : 'hours'}
                <input
                  type="range"
                  min="0.5"
                  step="0.5"
                  max="24"
                  value={hours}
                  onChange={(e) => setHours(Number(e.target.value))}
                />
              </label>
              <button className="primary" onClick={() => go('timing')}>
                Continue
              </button>
              <button onClick={() => go('appliance')}>← Back</button>
              {back}
            </>
          )}
          {stage === 'timing' && (
            <>
              {home && <RateReveal home={home} />}
              <h2>
                {home?.peakWindow
                  ? 'Does your ' +
                    device +
                    ' run during ' +
                    home.peakWindow +
                    '?'
                  : 'When do you run your ' + device + '?'}
              </h2>
              <div className="goalList">
                {(home?.peakWindow
                  ? ['Often', 'Sometimes', 'Never']
                  : ['Morning', 'Afternoon', 'Evening', 'Overnight']
                ).map((answer) => (
                  <button
                    key={answer}
                    onClick={() => {
                      setTiming(answer)
                      go('report')
                    }}
                  >
                    {answer}
                    <span aria-hidden="true">→</span>
                  </button>
                ))}
              </div>
              <button onClick={() => go('hours')}>← Back</button>
              {back}
            </>
          )}
        </section>
      </main>
      <footer>
        <span>© {copyrightYear} Solar Explorer</span>
        <nav aria-label="Footer">
          <button onClick={() => showInfo('About')}>About</button>
          <button onClick={() => showInfo('Privacy')}>Privacy</button>
        </nav>
      </footer>
    </>
  )
}
