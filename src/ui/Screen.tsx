import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { touSource } from '../../shared/rates/sce'
import { routes } from '../../shared/routes'
import { useDraft } from '../draft/useDraft'
import { loadDraft } from '../draft/storage'
import { useSession } from '../homes/useSession'
import Icon from './Icon'
import PriceNow from './PriceNow'

const pricesSince = new Date(touSource.effectiveDate).toLocaleDateString(
  'en-US',
  {
    dateStyle: 'long',
    timeZone: 'UTC',
  },
)

type Props = {
  title: string
  /** The browser tab title, when it should differ from the heading. */
  tab?: string
  intro?: ReactNode
  progress?: { current: number; total: number }
  /** The picture beside the page. Without one, the page is a single column. */
  house?: ReactNode
  nav?: ReactNode
  /** Centers a short page, such as a form, from top to bottom. */
  centered?: boolean
  children: ReactNode
}

export default function Screen({
  title,
  tab = title,
  intro,
  progress,
  house,
  nav,
  centered,
  children,
}: Props) {
  const { account } = useSession()
  const [draft, dispatch] = useDraft()
  return (
    <>
      <title>{tab + ' | Solar Explorer'}</title>
      <header className="site">
        <Link className="brand" to={routes.bill}>
          <svg aria-hidden="true" viewBox="0 0 32 32">
            <rect width="32" height="32" rx="3" />
            <path d="M5 19 16 9.5 27 19M16 3.5v2.8M6.5 7l1.9 2M25.5 7l-1.9 2" />
            <path d="M9.5 20.5h13l2 6h-17z" />
          </svg>
          Solar Explorer
        </Link>
        <PriceNow />
        <nav aria-label="Site">
          <Link to={account ? routes.account : routes.signIn}>
            <Icon name="account" />
            <span>{account ? 'Account' : 'Sign in'}</span>
          </Link>
        </nav>
      </header>
      {draft.sample && (
        <div className="sampleNotice">
          <span>You're viewing a sample home.</span>
          <Link
            to={routes.bill}
            replace
            onClick={() =>
              dispatch({
                type: 'exit-sample',
                previous: loadDraft(localStorage),
              })
            }
          >
            Exit sample
          </Link>
        </div>
      )}
      <div className="frame">
        <div className={house ? 'studio' : 'plain'}>
          {house}
          <div className="panel">
            {nav}
            <main className={centered ? 'centered' : undefined}>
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
                <h1 tabIndex={-1}>{title}</h1>
                {intro && <p className="intro">{intro}</p>}
              </div>
              {children}
            </main>
          </div>
        </div>
      </div>
      <footer>
        <p>
          Not affiliated with{' '}
          <span className="roomy">Southern California Edison</span>
          <abbr className="tight" title="Southern California Edison">
            SCE
          </abbr>
        </p>
        <p className="roomy">
          Prices from {touSource.label}, {pricesSince}
        </p>
        <Link to={routes.terms}>Terms and privacy</Link>
      </footer>
    </>
  )
}
