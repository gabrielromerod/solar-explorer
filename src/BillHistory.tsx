import type { Home } from '../shared/contracts/bill'
export default function BillHistory({
  homes,
  remove,
}: {
  homes: Home[]
  remove: (month: string) => void
}) {
  if (homes.length < 2) return null
  const last = homes.at(-1)!
  const previous = homes.at(-2)!
  const change = last.kwh - previous.kwh
  const currency = (n: number) =>
    n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
  return (
    <article className="billEntries">
      <h2>Compare bills</h2>
      <p>
        Compared with {previous.month}, you bought{' '}
        {change === 0
          ? 'the same amount of electricity'
          : Math.abs(change).toFixed(1) +
            ' kWh ' +
            (change > 0 ? 'more' : 'less')}{' '}
        in {last.month}. Your amount due changed by{' '}
        {currency(last.cost - previous.cost)}.
      </p>
      <table>
        <caption>Confirmed bills</caption>
        <thead>
          <tr>
            <th>Month</th>
            <th>Grid kWh</th>
            <th>Amount due</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {homes.map((item) => (
            <tr key={item.month}>
              <th scope="row">{item.month}</th>
              <td>{item.kwh}</td>
              <td>{currency(item.cost)}</td>
              <td>
                <button
                  aria-label={'Remove ' + item.month}
                  onClick={() => remove(item.month)}
                >
                  Remove
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {last.generation !== undefined && previous.generation !== undefined && (
        <p>
          Solar production changed by{' '}
          {(last.generation - previous.generation).toFixed(1)} kWh between these
          periods. Check weather, period length and monitor gaps before assuming
          a problem.
        </p>
      )}
    </article>
  )
}
