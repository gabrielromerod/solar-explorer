import { userMessage } from '../api'
import { generatePath, Link, useNavigate, useParams } from 'react-router'
import type { SavedHome } from '../../shared/contracts/home'
import { eveningShare } from '../../shared/insights/bill'
import { rateRules } from '../../shared/insights/ahead'
import { whyRules } from '../../shared/insights/why'
import { wordsFor } from '../../shared/insights/wording'
import { routes } from '../../shared/routes'
import { billDates, monthName } from '../bill/describe'
import { reduceDraft } from '../draft/draft'
import { nextStep } from '../draft/steps'
import { useDraft } from '../draft/useDraft'
import { addingBill, stepRoute } from '../start/useStep'
import { BillHistory, PriceHistory } from '../summary/Charts'
import { InsightText } from '../summary/Evidence'
import Sections from '../summary/Sections'
import House from '../ui/House'
import { partsOf } from '../ui/parts'
import Icon from '../ui/Icon'
import Screen from '../ui/Screen'
import { useHomes } from './savedHomes'
import { SaveStatus } from './HomeSync'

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

/** One thing about the latest bill that the bill itself doesn't say. */
function latest({ bills }: SavedHome) {
  const bill = bills.at(-1)
  if (!bill) return 'No bills yet'
  const [main] = whyRules(bill, bills.at(-2))
  if (main && main.id !== 'W2')
    return `${monthName(bill)}: ${wordsFor(main).title}`
  const share = eveningShare(bill)
  return share === undefined
    ? 'Latest bill: ' + billDates(bill)
    : `${monthName(bill)}: ${Math.round(share * 100)}% used from 4 to 9 pm`
}

export function Homes() {
  const [draft] = useDraft()
  const { data: homes, error, refetch } = useHomes()
  if (!homes)
    return (
      <LoadingHomes
        problem={error ? userMessage(error) : undefined}
        retry={() => void refetch()}
      />
    )
  // A home that isn't finished exists only in this browser.
  const unsaved =
    !draft.sample && draft.bill && !homes.some(({ id }) => id === draft.homeId)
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
      <LoadingHomes
        problem={error ? userMessage(error) : undefined}
        retry={() => void refetch()}
      />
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
  const { bills } = home
  const average = rateRules(bills).find(({ id }) => id === 'R2')
  return (
    <Screen
      title={home.address}
      house={<House {...partsOf(home.answers)} />}
      intro={bills.length > 0 ? latest(home) : 'This home has no bills yet.'}
    >
      {bills.length > 0 && (
        <Sections
          single
          sections={[
            { name: 'Trends', content: <BillHistory bills={bills} /> },
            {
              name: 'Your prices',
              content: (
                <>
                  <h2>Your price per kWh</h2>
                  <PriceHistory
                    bills={bills}
                    average={average && <InsightText insight={average} />}
                  />
                </>
              ),
            },
          ]}
        />
      )}
      <div className="actions">
        {bills.length > 0 ? (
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
