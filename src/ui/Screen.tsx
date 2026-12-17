import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { routes } from '../../shared/routes'
import { useSession } from '../homes/useSession'
import Icon from './Icon'
import PriceStrip from './PriceStrip'

type Props = {
  title: string
  /** The browser tab title, when it should differ from the heading. */
  tab?: string
  intro?: ReactNode
  /** Says that the page shows example numbers. Read before the heading. */
  example?: string
  progress?: { current: number; total: number }
  /** The picture beside the page. Without one, the page is a single column. */
  house?: ReactNode
  nav?: ReactNode
  children: ReactNode
}

export default function Screen({
  title,
  tab = title,
  intro,
  example,
  progress,
  house,
  nav,
  children,
}: Props) {
  const { profile } = useSession()
  return (
    <>
      <title>{tab + ' | Solar Explorer'}</title>
      <PriceStrip />
      <header className="site">
        <Link className="brand" to={routes.bill}>
          <svg aria-hidden="true" viewBox="0 0 32 32">
            <rect width="32" height="32" rx="3" />
            <path d="M5 19 16 9.5 27 19M16 3.5v2.8M6.5 7l1.9 2M25.5 7l-1.9 2" />
            <path d="M9.5 20.5h13l2 6h-17z" />
          </svg>
          Solar Explorer
        </Link>
        <nav aria-label="Site">
          <Link to={profile ? routes.account : routes.signIn}>
            <Icon name="account" />
            {profile ? 'Account' : 'Sign in'}
          </Link>
        </nav>
      </header>
      <div className="frame">
        <div className={house ? 'studio' : 'plain'}>
          {house}
          <div className="panel">
            {nav}
            <main>
              <div className="heading">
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
              {children}
            </main>
            <footer>
              <Link to={routes.terms}>Terms and privacy</Link>
            </footer>
          </div>
        </div>
      </div>
    </>
  )
}
