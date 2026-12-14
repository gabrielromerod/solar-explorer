import { authPaths, signedInPath } from '../shared/routes.ts'
import { session, signOut, saveProfile } from './session'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import {
  accountMode,
  preferences,
  localLink,
  modePath,
  testPath,
  type Profile,
  type Preferences,
} from '../shared/contracts/profile'
import ConfirmHome from './ConfirmHome'

function SignIn({ done }: { done: (profile: Profile) => void }) {
  const [local, setLocal] = useState<boolean>()
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    fetch(modePath, { signal: controller.signal })
      .then((r) => r.json())
      .then((data) => setLocal(accountMode.parse(data).local))
      .catch(() => {
        if (!controller.signal.aborted)
          setError('Sign-in is unavailable. Please retry.')
      })
    return () => controller.abort()
  }, [attempt])
  const onVerified = useEffectEvent(done)
  useEffect(() => {
    if (!sent) return
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    async function check() {
      const active = await session(controller.signal).catch(() => null)
      if (controller.signal.aborted) return
      if (active) onVerified(active)
      else timer = setTimeout(check, 2500)
    }
    timer = setTimeout(check, 2500)
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [sent])
  return (
    <>
      <h2 id="accountTitle">{sent ? 'Check your email' : 'Sign in'}</h2>
      {sent ? (
        <>
          <p role="status">Open the link in this browser to continue.</p>
          <button className="link" onClick={() => setSent(false)}>
            Request another link
          </button>
        </>
      ) : (
        <>
          <p>Save your home, compare bills and keep your charging plan.</p>
          <form
            className="intake"
            onSubmit={async (e) => {
              e.preventDefault()
              if (local === undefined || pending) return
              setPending(true)
              setError('')
              try {
                const res = await fetch(local ? testPath : authPaths.signIn, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(
                    local
                      ? {}
                      : {
                          email: new FormData(e.currentTarget).get('email'),
                          callbackURL: signedInPath,
                        },
                  ),
                })
                if (!res.ok) throw Error()
                if (!local) {
                  setSent(true)
                  return
                }
                const url = new URL(localLink.parse(await res.json()).url)
                if (
                  url.origin !== location.origin ||
                  url.pathname !== authPaths.verify
                )
                  throw Error()
                await fetch(url)
                const active = await session()
                if (!active) throw Error()
                done(active)
              } catch {
                setError(
                  'Couldn’t sign in. Check your connection and try again.',
                )
              } finally {
                setPending(false)
              }
            }}
          >
            {local === false && (
              <label>
                Email address
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                />
              </label>
            )}
            {local === undefined && error ? (
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setError('')
                  retry(attempt + 1)
                }}
              >
                Retry
              </button>
            ) : (
              <button
                className="primary"
                disabled={pending || local === undefined}
              >
                {pending || local === undefined
                  ? 'Connecting…'
                  : local
                    ? 'Use local account'
                    : 'Email me a sign-in link'}
              </button>
            )}
          </form>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  )
}

type Props = {
  profile: Profile | null
  signedIn: (active: Profile) => void
  cancel: () => void
  update: (active: Profile | null) => void
  current: Partial<Preferences>
  openReport: () => void
  openEV: () => void
  openSolar: () => void
}
function ProfilePanel({
  profile,
  update,
  current: draft,
  openReport,
  openEV,
  openSolar,
}: Props & { profile: Profile }) {
  const { data } = profile
  const [view, setView] = useState<'overview' | 'home' | 'clear' | 'name'>(
    'overview',
  )
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const back = () => {
    setView('overview')
    setError('')
    setMessage('')
  }
  async function save(changes: Partial<Preferences>, status: string) {
    if (pending) return
    setPending(true)
    setError('')
    setMessage('')
    try {
      const next = await saveProfile(profile, { ...data, ...changes })
      update(next)
      setView('overview')
      setMessage(status)
    } catch (e) {
      const latest = await session().catch(() => profile)
      if (latest?.owner !== profile.owner) {
        update(null)
        return
      }
      update(latest)
      setError(
        e instanceof TypeError
          ? 'Unable to save. Check your connection.'
          : e instanceof Error
            ? e.message
            : 'Try again.',
      )
    } finally {
      setPending(false)
    }
  }
  const current =
    preferences.safeParse({ ...draft, name: data.name }).data ?? draft
  const latest = data.report?.bills.at(-1)
  const changedReport =
    current.report &&
    JSON.stringify(current.report) !== JSON.stringify(data.report)
  const changedEV =
    current.ev && JSON.stringify(current.ev) !== JSON.stringify(data.ev)
  const changedHome =
    current.home && JSON.stringify(current.home) !== JSON.stringify(data.home)
  return (
    <>
      <h2 id="accountTitle">My profile</h2>
      <div className="profileContent" aria-busy={pending}>
        {view === 'home' ? (
          <ConfirmHome
            initial={data.home?.address ?? current.home?.address ?? ''}
            back={back}
            done={(home) => save({ home }, 'Home saved.')}
          />
        ) : view === 'clear' ? (
          <>
            <h3>Remove saved data?</h3>
            <p>
              This removes your saved home, bills, solar estimate and charging
              plan from this account.
            </p>
            <button
              className="primary"
              disabled={pending}
              onClick={() =>
                save(
                  {
                    report: undefined,
                    home: undefined,
                    ev: undefined,
                    solar: undefined,
                  },
                  'Saved data removed.',
                )
              }
            >
              Remove saved data
            </button>
            <button className="link" onClick={back}>
              Cancel
            </button>
          </>
        ) : view === 'name' ? (
          <form
            className="intake"
            onSubmit={(e) => {
              e.preventDefault()
              void save(
                { name: String(new FormData(e.currentTarget).get('name')) },
                'Name saved.',
              )
            }}
          >
            <label>
              Display name
              <input
                name="name"
                autoComplete="nickname"
                defaultValue={data.name}
                maxLength={60}
              />
            </label>
            <button className="primary" disabled={pending}>
              Save name
            </button>
            <button type="button" className="link" onClick={back}>
              Cancel
            </button>
          </form>
        ) : (
          <>
            <div className="profileRow">
              <div>
                <strong>
                  {data.name ||
                    (profile.local ? 'Local account' : 'My account')}
                </strong>
                {!profile.local && <small>{profile.email}</small>}
              </div>
              <button onClick={() => setView('name')}>Edit name</button>
            </div>
            <div className="profileRow">
              <div>
                <strong>My home</strong>
                <small>{data.home?.address ?? 'No saved address'}</small>
              </div>
              <button onClick={() => setView('home')}>
                {data.home ? 'Edit home' : 'Add home'}
              </button>
            </div>
            {changedHome && !changedReport && (
              <button
                className="secondary"
                disabled={pending}
                onClick={() => save({ home: current.home }, 'Home saved.')}
              >
                Save current home
              </button>
            )}
            <div className="profileRow">
              <div>
                <strong>Energy report</strong>
                <small>
                  {latest
                    ? latest.month +
                      ' · $' +
                      latest.cost.toFixed(2) +
                      ' · ' +
                      latest.kwh +
                      ' kWh'
                    : 'No saved bills'}
                </small>
              </div>
              {latest && <button onClick={openReport}>Open report</button>}
            </div>
            {changedReport && (
              <button
                className="primary"
                disabled={pending}
                onClick={() =>
                  save(
                    { report: current.report, home: current.home ?? data.home },
                    'Report saved.',
                  )
                }
              >
                {latest ? 'Replace saved report' : 'Save report'}
                {changedHome ? ' and home' : ''}
              </button>
            )}
            {(data.solar || current.solar) && (
              <div className="profileRow">
                <div>
                  <strong>Solar estimate</strong>
                  <small>
                    {data.solar
                      ? Math.round(
                          data.solar.production.annualProduction,
                        ).toLocaleString('en-US') + ' kWh per year'
                      : 'No saved estimate'}
                  </small>
                </div>
                {data.solar && (
                  <button onClick={openSolar}>Open estimate</button>
                )}
              </div>
            )}
            {current.solar &&
              JSON.stringify(current.solar) !== JSON.stringify(data.solar) && (
                <button
                  className="primary"
                  disabled={pending}
                  onClick={() =>
                    save({ solar: current.solar }, 'Solar estimate saved.')
                  }
                >
                  {data.solar ? 'Replace saved estimate' : 'Save estimate'}
                </button>
              )}
            {(data.ev || current.ev) && (
              <div className="profileRow">
                <div>
                  <strong>EV charging</strong>
                  <small>
                    {data.ev
                      ? [data.ev.make, data.ev.model].join(' ')
                      : 'No saved plan'}
                  </small>
                </div>
                {data.ev && <button onClick={openEV}>Open plan</button>}
              </div>
            )}
            {changedEV && (
              <button
                className="primary"
                disabled={pending}
                onClick={() => save({ ev: current.ev }, 'Charging plan saved.')}
              >
                {data.ev ? 'Replace saved plan' : 'Save charging plan'}
              </button>
            )}
            <div className="profileRow">
              <button
                disabled={pending}
                onClick={async () => {
                  setPending(true)
                  try {
                    await signOut()
                    update(null)
                  } catch {
                    setError('Couldn’t sign out. Try again.')
                    setPending(false)
                  }
                }}
              >
                Sign out
              </button>
              {(data.home || latest || data.ev || data.solar) && (
                <button disabled={pending} onClick={() => setView('clear')}>
                  Remove saved data
                </button>
              )}
            </div>
          </>
        )}
        {message && <div role="status">{message}</div>}
        {error && <div role="alert">{error}</div>}
      </div>
    </>
  )
}

export default function Account(props: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      className="account"
      ref={ref}
      aria-labelledby="accountTitle"
      onCancel={props.cancel}
    >
      <button className="x" aria-label="Close" onClick={props.cancel}>
        ×
      </button>
      {props.profile ? (
        <ProfilePanel {...props} profile={props.profile} />
      ) : (
        <SignIn done={props.signedIn} />
      )}
    </dialog>
  )
}
