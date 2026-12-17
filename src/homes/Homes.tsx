import { generatePath, Link, Navigate, Outlet, useParams } from 'react-router'
import { routes } from '../../shared/routes'
import { nextStep } from '../draft/steps'
import { useDraft } from '../draft/useDraft'
import { addingBill, stepRoute } from '../start/useStep'
import { months } from '../summary/sample'
import House from '../ui/House'
import { partsOf } from '../ui/parts'
import Icon from '../ui/Icon'
import Screen from '../ui/Screen'
import { useSession } from './useSession'

// Until homes are saved to the account, the only home is the one in this browser.
const browserHome = 'this-browser'

/** Shows a page to signed-in people and sends guests to sign in. */
export function SignedInOnly() {
  const { profile, failed, retry } = useSession()
  if (profile) return <Outlet />
  if (profile === null) return <Navigate replace to={routes.signIn} />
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

export function Homes() {
  const [draft] = useDraft()
  if (!draft.bill)
    return (
      <Screen
        title="Add your first bill"
        tab="Your homes"
        house={<House evening />}
        intro="Each month you add shows whether your use, your timing or SCE’s prices changed."
      >
        <Link className="action" to={routes.bill} state={addingBill}>
          Add your SCE bill
        </Link>
      </Screen>
    )
  const step = nextStep(draft)
  return (
    <Screen title="Your homes" house={<House {...partsOf(draft)} />}>
      <ul className="menu" role="list">
        <li>
          <Link
            to={
              step === 'summary'
                ? generatePath(routes.home, { id: browserHome })
                : stepRoute[step]
            }
          >
            <Icon name="home" />
            <span>
              <strong>
                {draft.address ?? draft.bill.facts.address ?? 'Your home'}
              </strong>
              <small>
                {step === 'summary'
                  ? 'Kept in this browser. Saving to your account isn’t connected yet.'
                  : 'Not finished yet'}
              </small>
            </span>
            <Icon name="next" />
          </Link>
        </li>
      </ul>
      <div className="actions">
        <Link className="action" to={routes.bill} state={addingBill}>
          Add this month’s bill
        </Link>
      </div>
    </Screen>
  )
}

export function HomeDetail() {
  const { id } = useParams()
  const [draft] = useDraft()
  if (id !== browserHome || nextStep(draft) !== 'summary')
    return (
      <Screen
        title="We couldn’t find that home"
        intro="It may have been deleted, or it belongs to another account."
      >
        <Link className="action" to={routes.homes}>
          See your homes
        </Link>
      </Screen>
    )
  return (
    <Screen
      title={draft.address ?? 'Your home'}
      house={<House {...partsOf(draft)} />}
      example="Example history. It doesn’t use your bills yet."
      intro="Your peak share went from 22% to 38%. That is why the bill went up while your use went down."
    >
      <section>
        <h2>Bill history</h2>
        <div className="scroll" role="region" aria-label="Bills" tabIndex={0}>
          <table>
            <caption>Each bill you added</caption>
            <thead>
              <tr>
                <th scope="col">Month</th>
                <th scope="col">Bought</th>
                <th scope="col">Energy cost</th>
                <th scope="col">From 4 to 9 pm</th>
              </tr>
            </thead>
            <tbody>
              {months.map(([month, ...values]) => (
                <tr key={month}>
                  <th scope="row">{month}</th>
                  {values.map((value) => (
                    <td key={value}>{value}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="actions">
        <Link className="action" to={routes.today}>
          See this home’s summary
        </Link>
      </div>
    </Screen>
  )
}
