import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { routes } from '../../shared/routes'
import { useSession } from '../homes/useSession'

type Props = {
  title: string
  /** The browser tab title, when it should differ from the heading. */
  tab?: string
  intro?: ReactNode
  /** Says that the page shows example numbers. Read before the heading. */
  example?: string
  progress?: { current: number; total: number }
  children: ReactNode
}

export default function Screen({
  title,
  tab = title,
  intro,
  example,
  progress,
  children,
}: Props) {
  const { profile } = useSession()
  return (
    <>
      <title>{tab + ' | Solar Explorer'}</title>
      <header className="masthead">
        <div className="column">
          <nav aria-label="Site" className="site">
            <Link className="brand" to={routes.bill}>
              Solar Explorer
            </Link>
            {profile ? (
              <Link to={routes.account}>Account</Link>
            ) : (
              <Link to={routes.signIn}>Sign in</Link>
            )}
          </nav>
          {progress && (
            <div className="progress">
              <label htmlFor="progress">
                Step {progress.current} of {progress.total}
              </label>
              <progress
                id="progress"
                max={progress.total}
                value={progress.current}
              />
            </div>
          )}
          {example && <p className="example">{example}</p>}
          <h1 tabIndex={-1}>{title}</h1>
          {intro && <p className="intro">{intro}</p>}
        </div>
      </header>
      <main className="column">{children}</main>
      <footer className="column">
        <Link to={routes.terms}>Terms and privacy</Link>
      </footer>
    </>
  )
}
