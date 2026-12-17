import { Navigate, Outlet } from 'react-router'
import { routes } from '../../shared/routes'
import Screen from '../ui/Screen'
import { useSession } from './useSession'

/** Shows a page to signed-in people and sends guests to sign in. */
export default function SignedInOnly() {
  const { account, failed, retry } = useSession()
  if (account) return <Outlet />
  if (account === null) return <Navigate replace to={routes.signIn} />
  if (!failed)
    return (
      <Screen title="Opening your homes">
        <p role="status">Checking your sign-in…</p>
      </Screen>
    )
  return (
    <Screen
      title="We couldn’t check your sign-in"
      intro="Your homes are safe. Check your connection."
    >
      <button type="button" className="action" onClick={retry}>
        Try again
      </button>
    </Screen>
  )
}
