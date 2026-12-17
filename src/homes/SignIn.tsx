import { useEffect, useEffectEvent, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import {
  accountMode,
  localLink,
  modePath,
  testPath,
  type Profile,
} from '../../shared/contracts/profile'
import { authPaths, routes } from '../../shared/routes'
import { session } from './session'
import House from '../ui/House'
import { partsOf } from '../ui/parts'
import Screen from '../ui/Screen'
import { useDraft } from '../draft/useDraft'
import { useSession } from './useSession'

const post = (path: string, body: unknown) =>
  fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

async function signInLocally() {
  const response = await post(testPath, {})
  if (!response.ok) throw Error('Local sign-in failed')
  const url = new URL(localLink.parse(await response.json()).url)
  if (url.origin !== location.origin || url.pathname !== authPaths.verify)
    throw Error('Unexpected sign-in link')
  await fetch(url)
  return session()
}

/** Checks for the session while the person opens the link from their email. */
function useSignedIn(waiting: boolean, done: (profile: Profile) => void) {
  const onSignedIn = useEffectEvent(done)
  useEffect(() => {
    if (!waiting) return
    const controller = new AbortController()
    let timer = setTimeout(check, 2500)
    async function check() {
      const active = await session(controller.signal).catch(() => null)
      if (controller.signal.aborted) return
      if (active) onSignedIn(active)
      else timer = setTimeout(check, 2500)
    }
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [waiting])
}

export default function SignIn() {
  const { profile, setProfile } = useSession()
  const [draft] = useDraft()
  const [local, setLocal] = useState<boolean>()
  const [sentTo, setSentTo] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    fetch(modePath, { signal: controller.signal })
      .then((response) => response.json())
      .then((data) => setLocal(accountMode.parse(data).local))
      .catch(() => {
        if (!controller.signal.aborted)
          setProblem('Sign-in isn’t available right now.')
      })
    return () => controller.abort()
  }, [attempt])
  useSignedIn(sentTo !== '', setProfile)

  if (profile) return <Navigate replace to={routes.homes} />
  const house = <House evening {...partsOf(draft)} />
  if (sentTo)
    return (
      <Screen
        title="Check your email"
        house={house}
        intro={`We sent a sign-in link to ${sentTo}.`}
      >
        <p role="status">Open the link in this browser to continue.</p>
        <button type="button" className="quiet" onClick={() => setSentTo('')}>
          Send another link
        </button>
      </Screen>
    )

  async function submit(form: FormData) {
    setBusy(true)
    setProblem('')
    try {
      if (local) {
        const active = await signInLocally()
        if (!active) throw Error('No session')
        setProfile(active)
        return
      }
      const email = String(form.get('email'))
      const response = await post(authPaths.signIn, {
        email,
        callbackURL: routes.signedIn,
      })
      if (!response.ok) throw Error('Link not sent')
      setSentTo(email)
    } catch {
      setProblem(
        'We couldn’t sign you in. Check your connection and try again.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen
      title="Save your home"
      tab="Sign in"
      house={house}
      intro="Add a bill each month and see whether your changes are working."
    >
      {local === undefined ? (
        problem && (
          <button
            type="button"
            className="action"
            onClick={() => {
              setProblem('')
              setAttempt(attempt + 1)
            }}
          >
            Try again
          </button>
        )
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (!busy) void submit(new FormData(event.currentTarget))
          }}
        >
          {!local && (
            <div className="field">
              <label htmlFor="email">Email address</label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
              />
              <p className="hint">
                We’ll email you a link. There’s no password.
              </p>
            </div>
          )}
          <button className="action" disabled={busy}>
            {busy
              ? 'Signing in…'
              : local
                ? 'Use the local test account'
                : 'Email me a sign-in link'}
          </button>
        </form>
      )}
      <p role="alert" className="problem">
        {problem}
      </p>
    </Screen>
  )
}

export function SignedIn() {
  const [params] = useSearchParams()
  if (!params.has('error')) return <Navigate replace to={routes.homes} />
  return (
    <Screen
      title="This sign-in link has expired"
      intro="Links work once and for a short time."
    >
      <Link className="action" to={routes.signIn}>
        Get a new link
      </Link>
    </Screen>
  )
}
