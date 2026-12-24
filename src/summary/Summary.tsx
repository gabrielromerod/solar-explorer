import { Link, Navigate } from 'react-router'
import { groupSavings } from '../../shared/insights/analyze'
import { outlook } from '../../shared/insights/ahead'
import { eveningShare } from '../../shared/insights/bill'
import {
  exportValue,
  flatShare,
  mainSeason,
  peakHours,
  pricesOn,
  timePlanOf,
} from '../../shared/insights/home'
import { printedCredits } from '../../shared/insights/credits'
import {
  billSource,
  changeBetween,
  peakShares,
} from '../../shared/insights/why'
import {
  between,
  cents,
  dollars,
  wordsFor,
} from '../../shared/insights/wording'
import { exportCredits } from '../../shared/rates/sce'
import { routes } from '../../shared/routes'
import { billDates, billUse, kwh, monthName } from '../bill/describe'
import { programOf } from '../draft/draft'
import { editLink } from '../start/useStep'
import { Bars, Changes, NetByMonth, Outlook, Split } from './Charts'
import DayCycle from './DayCycle'
import { Evidence, InsightText, Proof, Savings, Sources } from './Evidence'
import Frame from './Frame'
import Sections, { type Section } from './Sections'
import { useReport } from './useReport'

const percent = (share: number) => Math.round(share * 100) + '%'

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
  const report = useReport()
  const { bill, insights, find } = report
  if (!bill) return <Navigate replace to={routes.bill} />
  const { own, small, rest } = groupSavings(insights)
  const all = [...own, ...small]
  const total = all.reduce(
    (sum, { range }) => ({
      low: sum.low + range!.low,
      high: sum.high + range!.high,
    }),
    { low: 0, high: 0 },
  )
  const car = find('E1') ?? find('E4')
  const plan = timePlanOf(bill)
  const hours =
    plan && `${peakHours(plan)[0] - 12} to ${peakHours(plan)[1] - 12} pm`
  // The bill can show evening use that the answers don't explain.
  const share = eveningShare(bill)
  const unexplained =
    plan && share !== undefined && share > flatShare(bill, plan)
      ? percent(share)
      : undefined
  return (
    <Frame
      view="today"
      title={
        total.high >= 1
          ? `Small changes could save ${between(total)} a month`
          : unexplained
            ? `You buy ${unexplained} of your electricity from ${hours}`
            : plan
              ? 'You already avoid the expensive hours'
              : 'Use less to pay less'
      }
      intro={`Estimated from your ${monthName(bill)} bill and your answers.`}
    >
      <Sections
        sections={[
          {
            name: 'Your day',
            content: <DayCycle bill={bill} report={report} />,
          },
          {
            name: 'What to do',
            content: (
              <>
                <h2>{all.length ? 'Savings a month' : 'What to do'}</h2>
                {own.length > 0 && <Savings items={own} />}
                {small.length > 0 && (
                  <p>
                    {own.length > 0 ? 'Smaller changes' : 'A few changes'} could
                    add about {dollars(Math.max(1, rest))}.{' '}
                    <Evidence about="smaller changes">
                      {small.map((insight) => (
                        <div key={insight.id}>
                          <p>{wordsFor(insight).text}</p>
                          <Proof insight={insight} />
                        </div>
                      ))}
                    </Evidence>
                  </p>
                )}
                {!all.length && (
                  <p>
                    {unexplained
                      ? `SCE charges the most from ${hours}, but nothing you listed runs then. Tell us what does, and we’ll show what moving it saves. `
                      : plan
                        ? `Nothing you listed runs from ${hours}. Keep it that way, and tell us if that changes. `
                        : bill.plan === 'D'
                          ? 'Your price depends on how much you use, not on when. Moving a load to another hour won’t change it.'
                          : 'We don’t have the prices of your plan, so we can’t say what moving a load would save.'}
                    {plan && (
                      <Link to={editLink('habits', 'today')}>
                        Change what runs in the evening
                      </Link>
                    )}
                  </p>
                )}
                {car && <InsightText insight={car} />}
              </>
            ),
          },
        ]}
      />
    </Frame>
  )
}

/** Why the bill changed, or what drove it when there is only one. */
function Why({ report }: { report: ReturnType<typeof useReport> }) {
  const { earlierBills, find } = report
  const bill = report.bill!
  const before = earlierBills.at(-1)
  const change = before && changeBetween(before, bill)
  const shares = peakShares(bill)
  const plan = timePlanOf(bill)
  const share = eveningShare(bill)
  const main = find('W1') ?? find('W2')
  return (
    <>
      {change ? (
        <>
          <h2>
            {Math.abs(change.total) < 0.5
              ? 'About the same as in '
              : `${dollars(change.total)} ${change.total < 0 ? 'less' : 'more'} than in `}
            {monthName(before)}
          </h2>
          <Changes
            rows={[
              { label: 'How much you used', value: change.use },
              { label: 'When you used it', value: change.timing },
              { label: 'SCE’s prices', value: change.price },
            ]}
          />
        </>
      ) : shares ? (
        <>
          <h2>The most expensive hours</h2>
          <Bars
            max={1}
            rows={[
              {
                label: 'Share of your kWh',
                value: shares.kwh,
                display: percent(shares.kwh),
              },
              {
                label: 'Share of your energy cost',
                value: shares.cost,
                display: percent(shares.cost),
                highlight: true,
              },
            ]}
          />
        </>
      ) : plan && share !== undefined ? (
        <>
          <h2>When you buy electricity</h2>
          <Bars
            max={1}
            rows={[
              {
                label: `Bought from ${peakHours(plan)[0] - 12} to ${peakHours(plan)[1] - 12} pm`,
                value: share,
                display: percent(share),
                highlight: true,
              },
              {
                label: 'Share of the day',
                value: flatShare(bill, plan),
                display: percent(flatShare(bill, plan)),
              },
            ]}
          />
        </>
      ) : (
        <>
          <h2>Why it costs this much</h2>
          <p>
            {bill.plan === 'D'
              ? 'Your plan has two prices. The second, higher one starts once you pass your baseline.'
              : 'This bill doesn’t split your use by time of day, so we can’t say how much the evening cost you.'}
          </p>
        </>
      )}
      {main ? (
        <InsightText insight={main} />
      ) : (
        (change || shares || share !== undefined) && (
          <Evidence about="this chart">
            <p>
              {change
                ? 'Use is the change in kWh at the old price. Timing is the change in each period’s share. Price is the change in SCE’s prices. Together they equal the change in energy charges, before fees and credits.'
                : 'We divide what the bill lists in SCE’s most expensive hours by its total.'}
            </p>
            <Sources sources={[billSource]} />
          </Evidence>
        )
      )}
      {find('W3') && <InsightText insight={find('W3')!} />}
      {!before && !main && <p>Add another bill to see what changed.</p>}
    </>
  )
}

export function YourBill() {
  const report = useReport()
  const { bill, find } = report
  if (!bill) return <Navigate replace to={routes.bill} />
  const use = billUse(bill)
  const rows = [
    ['Dates', billDates(bill)],
    ['Plan', bill.plan],
    ['Power from', bill.community],
    [use?.label, use?.value],
    ['Sent to SCE', bill.exports === undefined ? undefined : kwh(bill.exports)],
  ].filter((row): row is [string, string] => Boolean(row[0] && row[1]))
  const years = outlook(bill, find('E4')?.values.night)
  const [ahead, history, own] = [find('R1'), find('R2'), find('R3')]
  const sections: Section[] = [
    { name: 'Why', content: <Why report={report} /> },
    {
      name: 'Ahead',
      content: (
        <>
          <h2>Estimated cost of a month</h2>
          {years && ahead ? (
            <>
              <Outlook years={years} />
              <InsightText insight={ahead} />
            </>
          ) : (
            <p>
              {bill.monthCost === undefined
                ? 'This bill doesn’t show this month’s electricity cost, so we can’t project it.'
                : 'Your credits covered this month’s electricity, so there is no cost to project.'}
            </p>
          )}
          {own ? (
            <InsightText insight={own} />
          ) : (
            history && <InsightText insight={history} />
          )}
        </>
      ),
    },
    ...(bill.history.length > 1
      ? [
          {
            name: 'By month',
            content: (
              <>
                <h2>Bought minus sent, in kWh</h2>
                <NetByMonth history={bill.history} />
              </>
            ),
          },
        ]
      : []),
    {
      name: 'Statement',
      content: (
        <>
          <h2>On your SCE statement</h2>
          <ul className="rows" role="list">
            {rows.map(([name, value]) => (
              <li key={name}>
                <span>{name}</span>
                <b>{value}</b>
              </li>
            ))}
          </ul>
          {bill.community && (
            <p>
              Two companies share this bill. SCE delivers the electricity, and{' '}
              {bill.community} supplies it.
            </p>
          )}
          {(['W4', 'W5'] as const).map((id) => {
            const insight = find(id)
            return insight && <InsightText key={id} insight={insight} />
          })}
        </>
      ),
    },
  ]
  return (
    <Frame
      view="bill"
      title={
        bill.amountDue === undefined
          ? `Your ${monthName(bill)} bill`
          : bill.amountDue < 0
            ? `${dollars(bill.amountDue)} credit`
            : '$' +
              bill.amountDue.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              }) +
              ' due'
      }
      intro={billDates(bill)}
    >
      <Sections sections={sections} />
    </Frame>
  )
}

export function YourSolar() {
  const report = useReport()
  const { draft, bill, solar, find, waiting, problem, retry, center } = report
  if (!bill || !solar) return <Navigate replace to={routes.today} />
  const { imports, exports } = bill
  const credits = printedCredits(bill)
  const went = find('S1')
  const doubt = find('S2')
  const worth = find('N1') ?? find('N2')
  const version = programOf(draft)?.version ?? 'nem2'
  const season = mainSeason(bill)
  const prices = pricesOn(bill, season)
  const evening =
    prices &&
    (version === 'solar-billing'
      ? exportCredits[season].evening
      : prices.peak - (prices.noon - exportValue(version, prices, season)))
  return (
    <Frame
      view="solar"
      title={
        went
          ? `Your home used ${kwh(Math.round(went.values.used!))} of solar that SCE never saw`
          : doubt
            ? 'Your bill shows more solar than we expected'
            : exports === undefined
              ? 'What your solar is worth'
              : `You sent ${kwh(exports)} to SCE`
      }
      intro={billDates(bill)}
    >
      <Sections
        sections={[
          {
            name: 'Where it went',
            content: (
              <>
                <h2>Where your solar went</h2>
                {went && (
                  <Split
                    parts={[
                      [
                        'Used at home',
                        went.values.used!,
                        kwh(Math.round(went.values.used!)),
                      ],
                      [
                        'Sent to SCE',
                        went.values.sent!,
                        kwh(Math.round(went.values.sent!)),
                      ],
                    ]}
                  />
                )}
                {went && <InsightText insight={went} />}
                {doubt && <InsightText insight={doubt} />}
                {went && (
                  <p className="hint">
                    {went.notes?.includes('roof-assumed')
                      ? 'Estimated for typical weather, assuming a south-facing roof.'
                      : 'Estimated for typical weather.'}
                  </p>
                )}
                {!went &&
                  !doubt &&
                  (exports === undefined ? (
                    <p>
                      This bill doesn’t say how much you sent to SCE, so we
                      can’t split what your panels made.
                    </p>
                  ) : waiting ? (
                    <p role="status">Estimating what your panels made…</p>
                  ) : problem ? (
                    <p role="alert">
                      {problem}{' '}
                      <button type="button" className="link" onClick={retry}>
                        Try again
                      </button>
                    </p>
                  ) : (
                    !center && (
                      <p>
                        We need your home on the map to estimate what your
                        panels made. Change your address to find it.
                      </p>
                    )
                  ))}
              </>
            ),
          },
          {
            name: 'Its value',
            content: (
              <>
                <h2>What one kWh is worth</h2>
                {prices && evening !== undefined ? (
                  <Bars
                    rows={[
                      {
                        label: 'You buy at noon',
                        value: prices.noon,
                        display: cents(prices.noon),
                      },
                      {
                        label: 'You send at noon',
                        value: exportValue(version, prices, season),
                        display: cents(exportValue(version, prices, season)),
                      },
                      {
                        label: 'You buy in the evening',
                        value: prices.peak,
                        display: cents(prices.peak),
                        highlight: true,
                      },
                      {
                        label: 'You send in the evening',
                        value: evening,
                        display: cents(evening),
                      },
                    ]}
                  />
                ) : (
                  <p>
                    This bill doesn’t print a price for each time of day, so we
                    can’t value what you send.
                  </p>
                )}
                {worth && <InsightText insight={worth} />}
              </>
            ),
          },
          {
            name: 'Rules',
            content: (
              <>
                <h2>Your credit rules</h2>
                {(['N3', 'N4'] as const).map((id) => {
                  const insight = find(id)
                  return insight && <InsightText key={id} insight={insight} />
                })}
                {version === 'solar-billing' && (
                  <p>
                    The Solar Billing Plan pays for each hour at its own price.
                    {bill.exportCredit !== undefined &&
                      ` This month it averaged ${cents(bill.exportCredit)} a kWh.`}
                  </p>
                )}
                <Meter
                  bill={bill}
                  credits={credits}
                  known={imports !== undefined && exports !== undefined}
                />
              </>
            ),
          },
        ]}
      />
    </Frame>
  )
}

/** The meter readings behind the solar numbers. */
function Meter({
  bill,
  credits,
  known,
}: {
  bill: NonNullable<ReturnType<typeof useReport>['bill']>
  credits: ReturnType<typeof printedCredits>
  known: boolean
}) {
  return (
    <>
      {known && (
        <ul className="rows" role="list">
          <li>
            <span>Bought from SCE</span>
            <b>{kwh(bill.imports!)}</b>
          </li>
          <li>
            <span>Sent to SCE</span>
            <b>{kwh(bill.exports!)}</b>
          </li>
        </ul>
      )}
      {(credits.length > 0 || bill.periods.length > 0) && (
        <Evidence about="your meter readings" title="Your meter readings">
          <p>
            The meter only sees what crosses it. Solar you use at home never
            reaches it.
          </p>
          {credits.map((credit) => (
            <p key={credit.season + credit.period}>
              {credit.season === 'summer' ? 'Summer' : 'Winter'}{' '}
              {credit.period.replaceAll('-', ' ')}: ${credit.total.toFixed(2)}{' '}
              credit for {kwh(credit.kwh)}, as ${credit.delivery.toFixed(2)}{' '}
              delivery and ${credit.generation.toFixed(2)} generation.
            </p>
          ))}
          <table>
            <caption>kWh in each period</caption>
            <thead>
              <tr>
                <th scope="col">Period</th>
                <th scope="col">Bought</th>
                <th scope="col">Sent</th>
                <th scope="col">Net</th>
              </tr>
            </thead>
            <tbody>
              {bill.periods.map((row) => (
                <tr key={row.season + row.period}>
                  <th scope="row">
                    {row.season === 'summer' ? 'Summer' : 'Winter'}{' '}
                    {row.period.replaceAll('-', ' ')}
                  </th>
                  <td>{row.imports ?? '—'}</td>
                  <td>{row.exports ?? '—'}</td>
                  <td>{row.net ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Sources sources={[billSource]} />
        </Evidence>
      )}
    </>
  )
}
