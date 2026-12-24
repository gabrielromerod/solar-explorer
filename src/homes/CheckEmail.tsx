import { useEffect, useEffectEvent, useState, type ReactNode } from 'react'
import type { Account } from '../../shared/contracts/account'
import { signInMinutes } from '../../shared/routes'
import { userMessage } from '../api'
import Icon from '../ui/Icon'
import Screen from '../ui/Screen'
import { session } from './session'

const inboxes = [
  ['Gmail', 'https://mail.google.com/', /^(gmail|googlemail)\.com$/],
  [
    'Outlook',
    'https://outlook.live.com/mail/',
    /^(outlook|hotmail|live|msn)\.com$/,
  ],
  ['Yahoo Mail', 'https://mail.yahoo.com/', /^(yahoo|ymail)\.com$/],
  ['iCloud Mail', 'https://www.icloud.com/mail', /^(icloud|me|mac)\.com$/],
] as const

const pauseSeconds = 30

type Props = {
  email: string
  house: ReactNode
  /** Opens a test account when this computer can't send email. */
  openLocally?: () => Promise<void>
  resend: () => Promise<void>
  changeEmail: () => void
  onSignedIn: (account: Account) => void
}

/** Waits for the person to open the link from their email. */
export default function CheckEmail({
  email,
  house,
  openLocally,
  resend,
  changeEmail,
  onSignedIn,
}: Props) {
  const [sentAt, setSentAt] = useState(() => Date.now())
  const [now, setNow] = useState(sentAt)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [problem, setProblem] = useState('')
  const seconds = Math.floor((now - sentAt) / 1000)
  const expired = seconds >= signInMinutes * 60
  const pause = Math.max(0, pauseSeconds - seconds)
  const signedIn = useEffectEvent(onSignedIn)

  useEffect(() => {
    document.querySelector('h1')?.focus()
  }, [expired])
  useEffect(() => {
    if (expired) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [expired])
  // This tab signs in by itself once the link was opened in the same browser.
  useEffect(() => {
    if (expired) return
    const controller = new AbortController()
    let timer = setTimeout(check, 2500)
    async function check() {
      const active = await session(controller.signal).catch(() => null)
      if (controller.signal.aborted) return
      if (active) signedIn(active)
      else timer = setTimeout(check, 2500)
    }
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [expired])

  async function run(task: () => Promise<void>, done?: () => void) {
    if (busy) return
    setBusy(true)
    setNotice('')
    setProblem('')
    try {
      await task()
      done?.()
    } catch (error) {
      setProblem(userMessage(error))
    } finally {
      setBusy(false)
    }
  }
  const sendAgain = () =>
    run(resend, () => {
      const sent = Date.now()
      setSentAt(sent)
      setNow(sent)
      setNotice('We sent a new link. The newest one is the one to open.')
    })
  const inbox = inboxes.find(([, , domain]) =>
    domain.test(email.split('@').at(-1)!.toLowerCase()),
  )
  const status = (
    <>
      <p role="status" className="hint">
        {notice}
      </p>
      <p role="alert" className="problem">
        {problem}
      </p>
    </>
  )
  const change = (
    <button type="button" className="quiet" onClick={changeEmail}>
      Use a different email
    </button>
  )

  if (expired)
    return (
      <Screen
        title="That link has expired"
        centered
        tab="Sign in"
        house={house}
        intro={`Links work for ${signInMinutes} minutes. We can send a new one to ${email}.`}
      >
        {status}
        <div className="actions">
          <button
            type="button"
            className="action"
            disabled={busy}
            onClick={sendAgain}
          >
            Send a new link
          </button>
          {change}
        </div>
      </Screen>
    )
  return (
    <Screen
      title={openLocally ? 'Email isn’t set up here' : 'Check your email'}
      centered
      house={house}
      intro={
        openLocally ? (
          'This computer can’t send links. Use a test account instead.'
        ) : (
          <>
            We sent a sign-in link to <strong>{email}</strong>.
          </>
        )
      }
    >
      {!openLocally && (
        <ul className="menu" role="list">
          <li>
            <div>
              <Icon name="clock" />
              <span>
                <strong>Open it within {signInMinutes} minutes</strong>
                <small>It works once. Check your spam folder too.</small>
              </span>
            </div>
          </li>
          <li>
            <div>
              <Icon name="check" />
              <span>
                <strong>Use this same browser</strong>
                <small>This page continues by itself.</small>
              </span>
            </div>
          </li>
        </ul>
      )}
      {status}
      <div className="actions">
        {openLocally ? (
          <button
            type="button"
            className="action"
            disabled={busy}
            onClick={() => run(openLocally)}
          >
            Open the test account
          </button>
        ) : (
          <>
            {inbox && (
              <a
                className="action"
                href={inbox[1]}
                target="_blank"
                rel="noreferrer"
              >
                Open {inbox[0]}
              </a>
            )}
            <button
              type="button"
              className="quiet"
              aria-disabled={pause > 0 || busy}
              onClick={() => {
                if (!pause) void sendAgain()
              }}
            >
              {pause ? `Send again in ${pause} s` : 'Send another link'}
            </button>
          </>
        )}
        {change}
      </div>
    </Screen>
  )
}
