import { useState, type ReactNode } from 'react'
import { Link, Navigate, NavLink } from 'react-router'
import { routes } from '../../shared/routes'
import { billDates, billUse, cents, kwh } from '../bill/describe'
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
import { reportFor } from '../../shared/insights/report'
import { Bars, Evidence, History, RateChart } from './ReportCharts'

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
  const plan = draft.bill?.plan
  const callouts: Callout[] = []
  if (plan && plan !== 'D' && !draft.bill?.community && !draft.bill?.discounted)
    callouts.push({
      at: 'grid',
      value: Math.round(priceNow(now, plan).price * 100) + '¢',
      label: 'SCE, now',
    })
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
  const { address, hasPanels, panelEstimate, habits } = draft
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
      value:
        panelEstimate === null
          ? 'Unknown'
          : panelEstimate.count === 0
            ? 'None'
            : panelEstimate.count +
              (panelEstimate.status === 'estimated' ? ' estimated' : ''),
      to: editLink('roof', view),
      spot: panelEstimate?.count
        ? {
            at: 'panels',
            value: String(panelEstimate.count),
            label:
              panelEstimate.status === 'estimated' ? 'Est. panels' : 'Panels',
          }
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
      value:
        ev === null
          ? 'Unknown'
          : ev === 'yes'
            ? 'Yes'
            : ev === 'planning'
              ? 'Planning to'
              : 'No',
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
      value: battery === null ? 'Unknown' : battery ? 'Yes' : 'No',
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
  const { bill } = draft
  if (!bill) return <Navigate replace to={routes.bill} />
  const { evening, hours, advice, rates, change } = reportFor(bill)
  return (
    <Frame
      view="today"
      title={
        evening
          ? `${Math.round(evening.share * 100)}% of grid purchases at ${hours}`
          : 'Your electricity at a glance'
      }
      intro={
        evening
          ? `${kwh(evening.kwh)} of ${kwh(evening.bought)}. ${billDates(bill)}.`
          : billDates(bill)
      }
    >
      <RateChart bill={bill} />
      <section>
        <h2>{advice ? 'Your next step' : 'Your daily average'}</h2>
        {advice && <p>{advice}</p>}
        {advice && (
          <p>
            At noon vs. 6 pm, each kWh costs{' '}
            {rates
              .map(({ gap, season }) => cents(gap) + ' less in ' + season)
              .join(' and ')}
            .
          </p>
        )}
        {change !== undefined && bill.dailyUse ? (
          <p>
            Daily {bill.solar ? 'net ' : ''}use was{' '}
            {Math.round(Math.abs(change) * 100)}%{' '}
            {change < 0 ? 'lower' : 'higher'} than a year ago.
          </p>
        ) : (
          !advice && (
            <p>
              {bill.dailyUse
                ? `${bill.dailyUse.thisYear} kWh a day this period.`
                : 'This bill doesn’t show a daily comparison.'}
            </p>
          )
        )}
      </section>
    </Frame>
  )
}

export function YourBill() {
  const [{ bill }] = useDraft()
  if (!bill) return <Navigate replace to={routes.bill} />
  const { net } = reportFor(bill)
  const use = billUse(bill)
  const rows: Row[] = [
    { title: 'Dates', value: billDates(bill) },
    { title: 'Plan', value: bill.plan ?? '' },
    { title: use?.label ?? '', value: use?.value ?? '' },
    {
      title: 'Sent to grid',
      value: bill.exports === undefined ? '' : kwh(bill.exports),
    },
  ].filter((row) => row.value)
  return (
    <Frame
      view="bill"
      title={
        bill.amountDue === undefined
          ? 'Your grid use'
          : '$' + bill.amountDue.toFixed(2) + ' due'
      }
      intro={
        net === undefined
          ? 'From your SCE statement.'
          : net === 0
            ? 'Grid purchases and exports balanced.'
            : `You ${net > 0 ? 'bought' : 'sent'} ${kwh(Math.abs(net))} more than you ${net > 0 ? 'sent' : 'bought'}.`
      }
    >
      <section>
        <h2>On your SCE statement</h2>
        <Rows rows={rows} />
      </section>
      <History bill={bill} />
    </Frame>
  )
}

export function YourSolar() {
  const [draft] = useDraft()
  const { bill } = draft
  if (!bill || !hasSolar(draft)) return <Navigate replace to={routes.today} />
  const { imports, exports } = bill
  const { net, credits } = reportFor(bill)
  const rows =
    imports === undefined || exports === undefined
      ? []
      : [
          {
            label: 'Bought from grid',
            value: imports,
            display: kwh(imports),
            highlight: true,
          },
          { label: 'Sent to grid', value: exports, display: kwh(exports) },
        ]
  return (
    <Frame
      view="solar"
      title={
        exports === undefined
          ? 'Your solar exports'
          : `You sent ${kwh(exports)} to the grid`
      }
      intro="The meter can’t see solar power you used at home. Exports are only the surplus."
    >
      <section>
        <h2>Grid exchange</h2>
        {rows.length ? (
          <Bars rows={rows} />
        ) : (
          <p>The bill doesn’t separate purchases and exports.</p>
        )}
        {net !== undefined && <p>Net electricity: {kwh(net)}</p>}
      </section>
      <section>
        <h2>What your credits cover</h2>
        <p>
          {bill.exportCredit !== undefined
            ? `Your average export credit was ${cents(bill.exportCredit)} per kWh.`
            : bill.program === 'nem2'
              ? 'SCE offsets energy by time period. Some fees still apply to every kWh you buy.'
              : 'This bill doesn’t list a single price for solar exports.'}
        </p>
        {credits.length === 1 &&
          credits.map((credit) => (
            <p key={credit.period}>
              <strong>${credit.total.toFixed(2)} credit</strong> for{' '}
              {kwh(credit.kwh)} of net exports during {credit.season}{' '}
              {credit.period} hours.
            </p>
          ))}
        {draft.panelEstimate?.status === 'estimated' && (
          <p>
            {draft.panelEstimate.count} panels estimated. Meter readings are
            independent of this count.
          </p>
        )}
        <Evidence>
          <p>
            {billDates(bill)}. We use the consumption and net generation columns
            on your SCE bill. Net electricity is purchases minus exports.
          </p>
          {credits.map((credit) => (
            <p key={credit.season + credit.period}>
              {credit.season} {credit.period}: ${credit.delivery.toFixed(2)}{' '}
              delivery + ${credit.generation.toFixed(2)} generation for{' '}
              {kwh(credit.kwh)} of net exports. Other exports already offset
              purchases within their time periods.
            </p>
          ))}
          {bill.periods.length > 0 && (
            <table>
              <caption>Meter readings in kWh</caption>
              <thead>
                <tr>
                  <th>Period</th>
                  <th>Bought</th>
                  <th>Sent</th>
                  <th>Net</th>
                </tr>
              </thead>
              <tbody>
                {bill.periods.map((r, i) => (
                  <tr key={i}>
                    <th scope="row">
                      {r.season} {r.period}
                    </th>
                    <td>{r.imports ?? '—'}</td>
                    <td>{r.exports ?? '—'}</td>
                    <td>{r.net ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Evidence>
      </section>
    </Frame>
  )
}

export function Upgrades() {
  const [draft] = useDraft()
  return (
    <Frame
      view="upgrades"
      title="Would a battery help?"
      intro="A bill alone can’t tell us whether a battery would pay for itself."
    >
      <section className="wide">
        <h2>What to compare</h2>
        <p>
          {hasSolar(draft)
            ? 'Compare the value of solar credits you would give up with the cost of evening power a battery could replace.'
            : 'Compare the cost of charging off peak with what you pay during peak hours.'}{' '}
          Include installation costs and energy lost during charging.
        </p>
      </section>
    </Frame>
  )
}
