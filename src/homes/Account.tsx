import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { routes } from '../../shared/routes'
import { deleteAccount, signOut } from './session'
import { useDraft } from '../draft/useDraft'
import House from '../ui/House'
import Icon from '../ui/Icon'
import { partsOf } from '../ui/parts'
import Screen from '../ui/Screen'
import { useSession } from './useSession'

export default function Account() {
  const { account, setAccount } = useSession()
  const [draft, dispatch] = useDraft()
  const client = useQueryClient()
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  async function leave(task: () => Promise<void>, failed: string) {
    setBusy(true)
    setProblem('')
    try {
      await task()
      // Someone else may use this browser next.
      if (draft.saved) dispatch({ type: 'reset' })
      client.clear()
      setAccount(null)
    } catch {
      setProblem(failed)
      setBusy(false)
      dialog.current?.close()
    }
  }
  return (
    <Screen
      title="Your account"
      centered
      house={<House evening {...partsOf(draft)} />}
      intro={account?.local ? 'Local test account' : account?.email}
    >
      <ul className="menu" role="list">
        <li>
          <Link to={routes.homes}>
            <Icon name="home" />
            <span>
              <strong>Your homes</strong>
              <small>Add this month’s bill or open a report</small>
            </span>
            <Icon name="next" />
          </Link>
        </li>
      </ul>
      <p role="alert" className="problem">
        {problem}
      </p>
      <div className="actions">
        <button
          type="button"
          className="quiet"
          disabled={busy}
          onClick={() => leave(signOut, 'We couldn’t sign you out. Try again.')}
        >
          Sign out
        </button>
        <button
          type="button"
          className="quiet"
          disabled={busy}
          onClick={() => dialog.current?.showModal()}
        >
          Delete account
        </button>
      </div>
      <dialog ref={dialog} aria-labelledby="deleteAccount">
        <h2 id="deleteAccount">Delete your account?</h2>
        <p>
          This removes your email, your homes and every bill you added. You
          can’t undo it.
        </p>
        <div className="actions">
          <button
            type="button"
            className="action"
            disabled={busy}
            onClick={() =>
              leave(
                deleteAccount,
                'We couldn’t delete your account. Try again.',
              )
            }
          >
            {busy ? 'Deleting…' : 'Delete everything'}
          </button>
          <button
            type="button"
            className="quiet"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            Keep my account
          </button>
        </div>
      </dialog>
    </Screen>
  )
}
