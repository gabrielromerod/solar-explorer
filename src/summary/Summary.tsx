import { useState, type CSSProperties, type ReactNode } from 'react'
import { Link, Navigate, NavLink } from 'react-router'
import { routes } from '../../shared/routes'
import { billDates, billUse } from '../bill/describe'
import { hasSolar, programOf } from '../draft/draft'
import { useDraft } from '../draft/useDraft'
import { SaveStatus } from '../homes/HomeSync'
import { useSession } from '../homes/useSession'
import { editLink, type SummaryView } from '../start/useStep'
import { isEvening, priceNow } from '../../shared/insights/prices'
import House, { type Callout } from '../ui/House'
import { partsOf } from '../ui/parts'
import Icon, { type IconName } from '../ui/Icon'
import Screen from '../ui/Screen'
import DayStrip from './DayStrip'
import {
  battery,
  billChange,
  changes,
  evening,
  solarMade,
  solarUse,
} from './sample'

type Row = { title: string; value: string }

function Rows({ rows }: { rows: Row[] }) {
  return (
    <ul className="rows" role="list">
      {rows.map(({ title, value }) => (
        <li key={title}>
          <span>{title}</span>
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
  children?: ReactNode
}) {
  const [draft] = useDraft()
  const { account } = useSession()
  const [now] = useState(() => new Date())
  const answers = useAnswers(view)
  const callouts: Callout[] = [
    {
      at: 'grid',
      value: Math.round(priceNow(now).price * 100) + '¢',
      label: 'SCE, now',
    },
  ]
  for (const { to, spot } of answers) if (spot) callouts.push({ ...spot, to })
  return (
    <Screen
      title={title}
      intro={intro}
      house={
        <House
          evening={isEvening(now)}
          callouts={callouts}
          below={
            <Answers
              className="menu beside"
              answers={answers.filter(
                ({ name, spot }) => name !== 'Address' && !spot,
              )}
            />
          }
          {...partsOf(draft)}
        >
          <Answers className="menu beside" answers={answers.slice(0, 1)} />
        </House>
      }
      nav={
        <nav aria-label="Summary" className="views">
          <NavLink className="yourHome" to={routes.yourHome}>
            <Icon name="home" />
            Home
          </NavLink>
          <NavLink end to={routes.today}>
            <Icon name="clock" />
            Today
          </NavLink>
          <NavLink to={routes.yourBill}>
            <Icon name="bill" />
            Bill
          </NavLink>
          {hasSolar(draft) && (
            <NavLink to={routes.yourSolar}>
              <Icon name="panels" />
              Solar
            </NavLink>
          )}
          <NavLink to={routes.upgrades}>
            <Icon name="upgrade" />
            Upgrades
          </NavLink>
        </nav>
      }
    >
      {children}
      <SaveStatus />
      {account === null && (
        <p className="save">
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

type Answer = {
  icon: IconName
  name: string
  value: ReactNode
  /** Where to change it. The bill settles some answers. */
  to?: string
  /** Where it shows on the house, if the home has it. */
  spot?: Pick<Callout, 'at' | 'value' | 'label'>
}

function useAnswers(view: SummaryView) {
  const [draft] = useDraft()
  const { address, hasPanels, panelCount, habits } = draft
  const { ev, dryerLoads, dishwasherRuns, airConditioning, battery } = habits
  const program = programOf(draft)
  const evening = [
    airConditioning && 'air conditioning',
    dryerLoads && count(dryerLoads, 'dryer load') + ' a week',
    dishwasherRuns && count(dishwasherRuns, 'dishwasher run') + ' a week',
  ]
    .filter(Boolean)
    .join(', ')
  const answers: Answer[] = [
    {
      icon: 'pin',
      name: 'Address',
      value: address,
      to: editLink('address', view),
    },
  ]
  if (hasPanels !== 'no')
    answers.push({
      icon: 'panels',
      name: 'Solar panels',
      value: panelCount || 'None',
      to: editLink('roof', view),
      spot: panelCount
        ? { at: 'panels', value: String(panelCount), label: 'Panels' }
        : undefined,
    })
  if (program)
    answers.push({
      icon: 'credit',
      name: 'Credit rules',
      value:
        programs[program.version] +
        (program.decidedBy === 'assumed' ? ', assumed' : ''),
      to: program.decidedBy === 'bill' ? undefined : editLink('solar', view),
    })
  const to = editLink('habits', view)
  answers.push(
    {
      icon: 'clock',
      name: 'From 4 to 9 pm',
      value: evening
        ? evening[0]!.toUpperCase() + evening.slice(1)
        : 'Nothing you listed',
      to,
    },
    {
      icon: 'car',
      name: 'Electric car',
      value: ev === 'yes' ? 'Yes' : ev === 'planning' ? 'Planning to' : 'No',
      to,
      spot:
        ev === 'yes' || ev === 'planning'
          ? {
              at: 'car',
              value: ev === 'yes' ? 'Yours' : 'Planned',
              label: 'Electric car',
            }
          : undefined,
    },
  )
  if (hasSolar(draft))
    answers.push({
      icon: 'battery',
      name: 'Home battery',
      value: battery ? 'Yes' : 'No',
      to,
      spot: battery
        ? { at: 'battery', value: 'Installed', label: 'Battery' }
        : undefined,
    })
  return answers
}

function Answers({
  answers,
  className,
}: {
  answers: Answer[]
  className: string
}) {
  return (
    <ul className={className} role="list">
      {answers.map(({ icon, name, value, to }) => {
        const text = (
          <>
            <Icon name={icon} />
            <span>
              <strong>{name}</strong>
              <small>{value}</small>
            </span>
          </>
        )
        return (
          <li key={name}>
            {to ? (
              <Link to={to}>
                <span className="hidden">Change </span>
                {text}
                <Icon name="next" />
              </Link>
            ) : (
              <div>{text}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** On phones the house and the answers have their own view. */
export function YourHome() {
  return (
    <Frame
      view="home"
      title="Your home"
      intro="These answers shape your report. Choose one to change it."
    />
  )
}

export function Today() {
  const [draft] = useDraft()
  const solar = hasSolar(draft)
  return (
    <Frame
      view="today"
      title="You used less and paid more. Here’s why."
      intro="Using 35 fewer kWh saved about $14. Using more from 4 to 9 pm cost about $24."
    >
      <section>
        <h2>Two changes worth about $18 a month</h2>
        <ul className="savings" role="list">
          {changes.map(({ icon, title, how, dollars }) => (
            <li key={title}>
              <Icon name={icon} />
              <span>
                <strong>{title}</strong>
                <small>{how}</small>
              </span>
              <span className="tag">
                <b>
                  <sup>$</sup>
                  {dollars}
                </b>{' '}
                <small>a month</small>
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2>
          {solar ? '5 pm: top price, fading solar' : '5 pm: you pay the most'}
        </h2>
        <DayStrip solar={solar} />
      </section>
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
  const { bill } = draft
  const use = bill && billUse(bill)
  const read: Row[] = [
    { title: 'Dates', value: bill ? billDates(bill) : '' },
    { title: 'Plan', value: bill?.plan ?? '' },
    { title: use?.label ?? '', value: use?.value ?? '' },
    {
      title: 'Sent to SCE',
      value: bill?.exports ? Math.round(bill.exports) + ' kWh' : '',
    },
    {
      title: 'Amount due',
      value:
        bill?.amountDue === undefined ? '' : '$' + bill.amountDue.toFixed(2),
    },
  ].filter((row) => row.value)
  return (
    <Frame
      view="bill"
      title="Your evening use raised this bill"
      intro="Only 38% of your electricity was used from 4 to 9 pm, but it made up 52% of your energy cost."
    >
      <section>
        <h2>From 4 to 9 pm</h2>
        <dl className="bars">
          <div style={{ '--share': evening.use + '%' } as CSSProperties}>
            <dt>Your electricity</dt>
            <dd>{evening.use}%</dd>
          </div>
          <div
            className="peak"
            style={{ '--share': evening.cost + '%' } as CSSProperties}
          >
            <dt>Your energy cost</dt>
            <dd>{evening.cost}%</dd>
          </div>
        </dl>
      </section>
      <section>
        <h2>What changed since last month</h2>
        <Rows rows={billChange} />
      </section>
      {read.length > 0 && (
        <section className="tall">
          <h2>What we read from your bill</h2>
          <Rows rows={read} />
        </section>
      )}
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
      <section className="wide">
        <h2>Where your solar went</h2>
        <p className="total">
          <b>{solarMade}</b> kWh made by your panels
        </p>
        <ul className="flow" role="list">
          {solarUse.map(({ icon, title, kwh }) => (
            <li key={title}>
              <Icon name={icon} />
              <b>{Math.round((kwh / solarMade) * 100)}%</b>
              <span>{title}</span>
              <span>{kwh} kWh</span>
            </li>
          ))}
        </ul>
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
      <section className="wide">
        <h2>Add a battery</h2>
        <p className="verdict">
          <b>
            {(solar ? battery.solar : battery.noSolar)[0]![2]!.split(' ')[0]}
          </b>
          <span>behind after 15 years, if you pay cash</span>
        </p>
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
