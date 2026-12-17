import {
  generatePath,
  Link,
  Navigate,
  Outlet,
  useNavigate,
  useParams,
} from 'react-router'
import type { SavedHome } from '../../shared/contracts/home'
import { eveningShare } from '../../shared/insights/bill'
import { routes } from '../../shared/routes'
import { billDates, monthName } from '../bill/describe'
import { reduceDraft } from '../draft/draft'
import { nextStep } from '../draft/steps'
import { useDraft } from '../draft/useDraft'
import { addingBill, stepRoute } from '../start/useStep'
import House from '../ui/House'
import { partsOf } from '../ui/parts'
import Icon from '../ui/Icon'
import Screen from '../ui/Screen'
import { useHomes } from './savedHomes'
import { SaveStatus } from './HomeSync'
import { useSession } from './useSession'

const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
})

/** Shows a page to signed-in people and sends guests to sign in. */
export function SignedInOnly() {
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

function LoadingHomes({
  problem,
  retry,
}: {
  problem?: string
  retry: () => void
}) {
  return problem ? (
    <Screen title="We couldn’t open your homes" intro={problem}>
      <button type="button" className="action" onClick={retry}>
        Try again
      </button>
    </Screen>
  ) : (
    <Screen title="Opening your homes">
      <p role="status">Getting your bills…</p>
    </Screen>
  )
}

const percent = (share: number) => Math.round(share * 100) + '%'

/** One thing about the latest bill that the bill itself doesn't say. */
function latest({ bills }: SavedHome) {
  const bill = bills.at(-1)
  if (!bill) return 'No bills yet'
  const share = eveningShare(bill)
  return share === undefined
    ? 'Latest bill: ' + billDates(bill)
    : `${monthName(bill)}: ${percent(share)} used from 4 to 9 pm`
}

export function Homes() {
  const [draft] = useDraft()
  const { data: homes, error, refetch } = useHomes()
  if (!homes)
    return (
      <LoadingHomes problem={error?.message} retry={() => void refetch()} />
    )
  // A home that isn't finished exists only in this browser.
  const unsaved = draft.bill && !homes.some(({ id }) => id === draft.homeId)
  if (!homes.length && !unsaved)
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
  const rows = homes.map((home) => ({
    key: home.id,
    to: generatePath(routes.home, { id: home.id }),
    title: home.address,
    detail: latest(home),
  }))
  if (unsaved)
    rows.unshift({
      key: draft.homeId,
      to: stepRoute[step],
      title: draft.address ?? draft.bill?.address ?? 'Your home',
      detail:
        step === 'summary' ? 'Not saved yet' : 'Not finished. Pick up here.',
    })
  return (
    <Screen
      title="Your homes"
      house={<House {...partsOf(homes[0]?.answers ?? draft)} />}
    >
      <ul className="menu" role="list">
        {rows.map(({ key, to, title, detail }) => (
          <li key={key}>
            <Link to={to}>
              <Icon name="home" />
              <span>
                <strong>{title}</strong>
                <small>{detail}</small>
              </span>
              <Icon name="next" />
            </Link>
          </li>
        ))}
      </ul>
      <SaveStatus />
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
  const [draft, dispatch] = useDraft()
  const navigate = useNavigate()
  const { data: homes, error, refetch } = useHomes()
  if (!homes)
    return (
      <LoadingHomes problem={error?.message} retry={() => void refetch()} />
    )
  const home = homes.find((each) => each.id === id)
  if (!home)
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
  function open(saved: SavedHome) {
    const action = { type: 'open', home: saved } as const
    dispatch(action)
    void navigate(stepRoute[nextStep(reduceDraft(draft, action))])
  }
  return (
    <Screen
      title={home.address}
      house={<House {...partsOf(home.answers)} />}
      intro="SCE charges the most from 4 to 9 pm, so watch that column as well as the total."
    >
      {home.bills.length > 0 && (
        <section>
          <h2>Bill history</h2>
          <div className="scroll" role="region" aria-label="Bills" tabIndex={0}>
            <table>
              <caption>Each bill you added, newest first</caption>
              <thead>
                <tr>
                  <th scope="col">Month</th>
                  <th scope="col">Bought</th>
                  <th scope="col">Electricity cost</th>
                  <th scope="col">From 4 to 9 pm</th>
                </tr>
              </thead>
              <tbody>
                {home.bills.toReversed().map((bill) => {
                  const share = eveningShare(bill)
                  return (
                    <tr key={bill.endsOn}>
                      <th scope="row">{monthName(bill)}</th>
                      <td>
                        {bill.imports === undefined
                          ? 'Not on bill'
                          : Math.round(bill.imports) + ' kWh'}
                      </td>
                      <td>
                        {bill.monthCost === undefined
                          ? 'Not on bill'
                          : dollars.format(bill.monthCost)}
                      </td>
                      <td>
                        {share === undefined ? 'Not on bill' : percent(share)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <div className="actions">
        {home.bills.length > 0 ? (
          <button type="button" className="action" onClick={() => open(home)}>
            See this home’s summary
          </button>
        ) : (
          <Link className="action" to={routes.bill} state={addingBill}>
            Add a bill
          </Link>
        )}
      </div>
    </Screen>
  )
}
