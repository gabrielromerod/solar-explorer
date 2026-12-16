import type { ReactNode } from 'react'
import { Link, Navigate, NavLink } from 'react-router'
import { routes } from '../../shared/routes'
import { hasSolar, programOf } from '../draft/draft'
import { useDraft } from '../draft/useDraft'
import { useSession } from '../homes/useSession'
import { editLink, type SummaryView } from '../start/useStep'
import Screen from '../ui/Screen'
import DayStrip from './DayStrip'
import { battery, billChange, changes, solarUse } from './sample'

type Row = { title: string; how?: string; value: string }

export function Rows({ rows }: { rows: Row[] }) {
  return (
    <ul className="rows" role="list">
      {rows.map(({ title, how, value }) => (
        <li key={title}>
          <div>
            <strong>{title}</strong>
            {how && <span className="hint">{how}</span>}
          </div>
          <b>{value}</b>
        </li>
      ))}
    </ul>
  )
}

function Frame({
  view,
  title,
  intro,
  children,
}: {
  view: SummaryView
  title: string
  intro: string
  children: ReactNode
}) {
  const [draft] = useDraft()
  const { profile } = useSession()
  return (
    <Screen
      title={title}
      intro={intro}
      example="Example results. They don’t use your bill or your answers yet."
    >
      <nav aria-label="Summary" className="views">
        <NavLink end to={routes.today}>
          Today
        </NavLink>
        <NavLink to={routes.yourBill}>Your bill</NavLink>
        {hasSolar(draft) && <NavLink to={routes.yourSolar}>Solar</NavLink>}
        <NavLink to={routes.upgrades}>Upgrades</NavLink>
      </nav>
      {children}
      <Answers view={view} />
      {profile === null && (
        <p>
          <Link to={routes.signIn}>Save this home</Link> to a free account to
          add next month’s bill.
        </p>
      )}
    </Screen>
  )
}

const programs = {
  nem1: 'Net metering, first version (NEM 1)',
  nem2: 'Net metering, second version (NEM 2)',
  'solar-billing': 'Solar Billing Plan',
}

const count = (value: number, unit: string) =>
  value + ' ' + unit + (value === 1 ? '' : 's')

type AnswerRow = {
  step: 'address' | 'roof' | 'solar' | 'habits'
  name: string
  value: ReactNode
}

function Answers({ view }: { view: SummaryView }) {
  const [draft] = useDraft()
  const program = programOf(draft)
  const { ev, dryerLoads, dishwasherRuns, airConditioning, battery } =
    draft.habits
  const evening = [
    airConditioning && 'air conditioning',
    dryerLoads && count(dryerLoads, 'dryer load') + ' a week',
    dishwasherRuns && count(dishwasherRuns, 'dishwasher run') + ' a week',
  ].filter(Boolean)
  const rows: (AnswerRow | null | false)[] = [
    { step: 'address', name: 'Address', value: draft.address },
    draft.hasPanels !== 'no' && {
      step: 'roof',
      name: 'Solar panels',
      value: draft.panelCount || 'None',
    },
    program && {
      step: 'solar',
      name: 'Credit rules',
      value:
        programs[program.version] +
        (program.decidedBy === 'assumed' ? ', assumed' : ''),
    },
    {
      step: 'habits',
      name: 'From 4 to 9 pm',
      value: evening.length ? evening.join(', ') : 'Nothing you listed',
    },
    {
      step: 'habits',
      name: 'Electric car',
      value: ev === 'yes' ? 'Yes' : ev === 'planning' ? 'Planning to' : 'No',
    },
    hasSolar(draft) && {
      step: 'habits',
      name: 'Home battery',
      value: battery ? 'Yes' : 'No',
    },
  ]
  return (
    <section>
      <h2>Your answers</h2>
      <dl className="answers">
        {rows.map(
          (row) =>
            row && (
              <div key={row.name}>
                <dt>{row.name}</dt>
                <dd>{row.value}</dd>
                {row.step === 'solar' &&
                program?.decidedBy === 'bill' ? null : (
                  <dd>
                    <Link to={editLink(row.step, view)}>
                      Change{' '}
                      <span className="hidden">{row.name.toLowerCase()}</span>
                    </Link>
                  </dd>
                )}
              </div>
            ),
        )}
      </dl>
    </section>
  )
}

export function Today() {
  const [draft] = useDraft()
  const solar = hasSolar(draft)
  return (
    <Frame
      view="today"
      title="You used less and paid more. Here’s why."
      intro="Using 35 fewer kWh saved you about $14. Using more of it from 4 to 9 pm cost you about $24."
    >
      <div className="split">
        <section>
          <h2>
            5 pm: you pay the most
            {solar ? ', and your panels are fading' : ''}
          </h2>
          <DayStrip solar={solar} />
        </section>
        <section>
          <h2>Two changes worth about $18 a month</h2>
          <Rows rows={changes} />
        </section>
      </div>
      <div className="actions">
        <Link className="action" to={routes.upgrades}>
          See if a battery pays off
        </Link>
      </div>
    </Frame>
  )
}

export function YourBill() {
  const [draft] = useDraft()
  const facts = draft.bill?.facts ?? {}
  const read: Row[] = [
    { title: 'Dates', value: facts.period ?? '' },
    { title: 'Plan', value: facts.rate ?? '' },
    {
      title: 'Bought from SCE',
      value: facts.kwh === undefined ? '' : facts.kwh + ' kWh',
    },
    {
      title: 'Sent to SCE',
      value: facts.exports ? facts.exports + ' kWh' : '',
    },
    {
      title: 'Amount due',
      value: facts.cost === undefined ? '' : '$' + facts.cost.toFixed(2),
    },
  ].filter((row) => row.value)
  return (
    <Frame
      view="bill"
      title="Your evening use raised this bill"
      intro="Only 38% of your electricity was used from 4 to 9 pm, but it made up 52% of your energy cost."
    >
      <div className="split">
        <section>
          <h2>What changed since last month</h2>
          <Rows rows={billChange} />
        </section>
        {read.length > 0 && (
          <section>
            <h2>What we read from your bill</h2>
            <p className="hint">These are your real numbers.</p>
            <Rows rows={read} />
          </section>
        )}
      </div>
    </Frame>
  )
}

export function YourSolar() {
  const [draft] = useDraft()
  if (!hasSolar(draft)) return <Navigate replace to={routes.today} />
  return (
    <Frame
      view="solar"
      title="Your home used most of its solar first"
      intro="Your panels made about 780 kWh. SCE only saw the 270 kWh you sent, so your bill doesn’t show the rest."
    >
      <section>
        <h2>Where your solar went</h2>
        <Rows rows={solarUse} />
      </section>
    </Frame>
  )
}

export function Upgrades() {
  const [draft] = useDraft()
  const solar = hasSolar(draft)
  return (
    <Frame
      view="upgrades"
      title="A battery wouldn’t pay for itself here"
      intro={
        solar
          ? 'SCE already credits most of the solar you send back, so storing it saves little.'
          : 'Without panels, a battery can only save the gap between cheap and expensive hours.'
      }
    >
      <section>
        <h2>Add a battery</h2>
        <div className="scroll" role="region" aria-label="Battery" tabIndex={0}>
          <table>
            <caption>Where you would stand after paying for it</caption>
            <thead>
              <tr>
                <th scope="col">Payment</th>
                <th scope="col">10 years</th>
                <th scope="col">15 years</th>
                <th scope="col">20 years</th>
              </tr>
            </thead>
            <tbody>
              {(solar ? battery.solar : battery.noSolar).map(
                ([payment, ...results]) => (
                  <tr key={payment}>
                    <th scope="row">{payment}</th>
                    {results.map((result, index) => (
                      <td key={index}>{result}</td>
                    ))}
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      </section>
    </Frame>
  )
}
