import { Navigate } from 'react-router'
import { routes } from '../../shared/routes'
import { billDates, billUse, cents, kwh } from '../bill/describe'
import { hasSolar } from '../draft/draft'
import { useDraft } from '../draft/useDraft'
import { reportFor } from '../../shared/insights/report'
import { Bars, Evidence, History, RateChart } from './ReportCharts'
import Frame from './Frame'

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
