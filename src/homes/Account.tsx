import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { routes } from '../../shared/routes'
import { signOut } from './session'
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
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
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
      <button
        type="button"
        className="quiet"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setProblem('')
          try {
            await signOut()
            // Someone else may use this browser next.
            if (draft.saved) dispatch({ type: 'reset' })
            client.clear()
            setAccount(null)
          } catch {
            setProblem('We couldn’t sign you out. Try again.')
            setBusy(false)
          }
        }}
      >
        {busy ? 'Signing out…' : 'Sign out'}
      </button>
      <p role="alert" className="problem">
        {problem}
      </p>
    </Screen>
  )
}
