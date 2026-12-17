import { useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import { routes } from '../../shared/routes'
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

/** The house, the answers and the tabs around every view of the report. */
export default function Frame({
  view,
  title,
  intro,
  children,
}: {
  view: SummaryView
  title: string
  intro?: ReactNode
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
      {!draft.sample && account === null && (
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
      to: editLink(draft.sample?.roof ? 'roof' : 'address', view),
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
