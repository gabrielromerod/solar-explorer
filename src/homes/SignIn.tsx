import { useEffect, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { z } from 'zod'
import {
  accountMode,
  localLink,
  modePath,
  testPath,
} from '../../shared/contracts/account'
import { authPaths, routes, signInMinutes } from '../../shared/routes'
import { api, AppError, userMessage } from '../api'
import { billDates } from '../bill/describe'
import { nextStep } from '../draft/steps'
import { stepRoute } from '../start/useStep'
import Icon from '../ui/Icon'
import CheckEmail from './CheckEmail'
import { session } from './session'
import House from '../ui/House'
import { partsOf } from '../ui/parts'
import Screen from '../ui/Screen'
import { useDraft } from '../draft/useDraft'
import { useSession } from './useSession'

async function signInLocally() {
  const link = await api.request(testPath, localLink, { body: {} })
  const url = new URL(link.url)
  if (url.origin !== location.origin || url.pathname !== authPaths.verify)
    throw Error('Unexpected sign-in link')
  await api.request(url.href, z.unknown())
  return session()
}

async function sendLink(email: string) {
  try {
    await api.request(authPaths.signIn, z.unknown(), {
      body: { email, callbackURL: routes.signedIn },
    })
  } catch (error) {
    const code = error instanceof AppError ? error.code : 'unexpected'
    throw new AppError(code, {
      message:
        code === 'too_many_requests'
          ? 'That’s a lot of links. Wait a minute and try again.'
          : code === 'service_unavailable'
            ? 'We couldn’t send the link. Check your connection and try again.'
            : 'We couldn’t send the link. Try again in a few minutes.',
      cause: error,
      retryAfter: error instanceof AppError ? error.retryAfter : undefined,
    })
  }
}

export default function SignIn() {
  const { account, setAccount } = useSession()
  const [draft] = useDraft()
  const [local, setLocal] = useState<boolean>()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    api
      .request(modePath, accountMode, { signal: controller.signal })
      .then((mode) => setLocal(mode.local))
      .catch(() => {
        if (!controller.signal.aborted)
          setProblem('Sign-in isn’t available right now.')
      })
    return () => controller.abort()
  }, [attempt])

  if (account) return <Navigate replace to={routes.homes} />
  const house = <House evening {...partsOf(draft)} />
  if (sent)
    return (
      <CheckEmail
        email={email}
        house={house}
        openLocally={
          local
            ? async () => {
                const active = await signInLocally().catch(() => null)
                if (!active)
                  throw new AppError('unexpected', {
                    message: 'The test account didn’t open.',
                  })
                setAccount(active)
              }
            : undefined
        }
        resend={() => sendLink(email)}
        changeEmail={() => setSent(false)}
        onSignedIn={setAccount}
      />
    )

  async function submit() {
    if (busy || local === undefined) return
    setBusy(true)
    setProblem('')
    try {
      if (!local) await sendLink(email)
      setSent(true)
    } catch (error) {
      setProblem(userMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const bill = draft.sample ? null : draft.bill
  const address = draft.address ?? bill?.address
  const unavailable = local === undefined && problem !== ''
  return (
    <Screen
      title={bill ? 'Save this home' : 'Sign in'}
      tab="Sign in"
      centered
      house={house}
      intro={
        draft.sample
          ? 'Your sample stays separate. Sign in to add your own bills.'
          : bill
            ? 'Then add next month’s bill to see if your changes worked.'
            : 'New here? The same link creates your free account.'
      }
    >
      <ul className="menu" role="list">
        {(bill
          ? ([
              ['home', address ?? 'Your home', 'With the answers you gave'],
              ['bill', 'Your first bill', billDates(bill)],
            ] as const)
          : ([
              [
                'bill',
                'Add a bill every month',
                'Your first one doesn’t need an account',
              ],
              [
                'clock',
                'See why it changed',
                'How much you used, when, or SCE’s prices',
              ],
            ] as const)
        ).map(([icon, title, detail]) => (
          <li key={title}>
            <div>
              <Icon name={icon} />
              <span>
                <strong>{title}</strong>
                <small>{detail}</small>
              </span>
            </div>
          </li>
        ))}
      </ul>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <div className="field">
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="name@example.com"
            required
            aria-describedby="emailHint"
            value={email}
            onChange={(event) => setEmail(event.currentTarget.value)}
          />
          <p className="hint" id="emailHint">
            No password. We only use your email to sign you in.
          </p>
        </div>
        <p role="alert" className="problem">
          {problem}
        </p>
        <div className="actions">
          {unavailable ? (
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
          ) : (
            <button className="action" disabled={busy || local === undefined}>
              {busy ? 'Sending…' : 'Email me a sign-in link'}
            </button>
          )}
          <Link className="quiet" to={stepRoute[nextStep(draft)]}>
            {draft.sample
              ? 'Back to sample'
              : bill
                ? 'Keep going without an account'
                : 'Try it with one bill'}
          </Link>
        </div>
      </form>
    </Screen>
  )
}

export function SignedIn() {
  const [params] = useSearchParams()
  const [draft] = useDraft()
  if (!params.has('error')) return <Navigate replace to={routes.homes} />
  return (
    <Screen
      title="This sign-in link has expired"
      centered
      intro={`Links work once, for ${signInMinutes} minutes.`}
      house={<House evening {...partsOf(draft)} />}
    >
      <Link className="action" to={routes.signIn}>
        Get a new link
      </Link>
    </Screen>
  )
}
