import { useState } from 'react'
import { Link } from 'react-router'
import { routes } from '../../shared/routes'
import { signOut } from '../session'
import Screen from '../ui/Screen'
import { useSession } from './useSession'

export default function Account() {
  const { profile, setProfile } = useSession()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  return (
    <Screen
      title="Your account"
      intro={profile?.local ? 'Local test account' : profile?.email}
    >
      <p>
        <Link to={routes.homes}>See your homes</Link>
      </p>
      <button
        type="button"
        className="action"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setProblem('')
          try {
            await signOut()
            setProfile(null)
          } catch {
            setProblem('We couldn’t sign you out. Try again.')
            setBusy(false)
          }
        }}
      >
        Sign out
      </button>
      <p role="alert" className="problem">
        {problem}
      </p>
    </Screen>
  )
}
