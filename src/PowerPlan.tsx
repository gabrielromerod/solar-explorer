import { useState } from 'react'

export type Load = { name: string; watts: string; hours: string }
const empty = () => ({ name: '', watts: '', hours: '' })

export default function PowerPlan({
  items,
  setItems,
  outage,
  back,
  backLabel,
  solar,
}: {
  items: Load[]
  setItems: (items: Load[]) => void
  outage: boolean
  back: () => void
  backLabel: string
  solar: () => void
}) {
  const [load, setLoad] = useState(empty)
  const energy = (item: Load) =>
    (Number(item.watts) * Number(item.hours)) / 1000
  const total = items.reduce((sum, item) => sum + energy(item), 0)
  const format = (n: number) =>
    n.toLocaleString('en-US', { maximumFractionDigits: 3 })
  return (
    <>
      <div className="reportTitle">
        <div className="row">
          <small>Daily energy use</small>
          <button onClick={back}>{backLabel}</button>
        </div>
        <h1>{outage ? 'Plan for an outage' : 'Appliance power use'}</h1>
      </div>
      <article className="solarForm">
        <h2>
          {outage ? 'What needs to stay on?' : 'What do you use each day?'}
        </h2>
        <p>
          Use the running watts on the device label. Count only the hours it
          runs during a typical day.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setItems([...items, load])
            setLoad(empty)
          }}
        >
          <label>
            Device
            <input
              required
              pattern=".*\S.*"
              value={load.name}
              placeholder="e.g. Refrigerator"
              onChange={(e) => setLoad({ ...load, name: e.target.value })}
            />
          </label>
          <label>
            Running power (watts)
            <input
              required
              type="number"
              min="0.1"
              step="any"
              value={load.watts}
              onChange={(e) => setLoad({ ...load, watts: e.target.value })}
            />
          </label>
          <label>
            Hours per day
            <input
              required
              type="number"
              min="0.01"
              max="24"
              step="any"
              value={load.hours}
              onChange={(e) => setLoad({ ...load, hours: e.target.value })}
            />
          </label>
          <button className="primary">Add device</button>
        </form>
      </article>
      <article className="solarSummary">
        <h2>{outage ? 'Daily backup energy' : 'Daily electricity use'}</h2>
        {items.length === 0 ? (
          <p>Add a device to estimate its electricity use.</p>
        ) : (
          <>
            <strong aria-live="polite">{format(total)} kWh</strong>
            <table>
              <thead>
                <tr>
                  <th scope="col">Device</th>
                  <th scope="col">kWh / day</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, i) => (
                  <tr key={i}>
                    <th scope="row">{item.name}</th>
                    <td>{format(energy(item))}</td>
                    <td>
                      <button
                        aria-label={'Remove ' + item.name}
                        onClick={() =>
                          setItems(items.filter((_, j) => j !== i))
                        }
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              {outage
                ? 'This total excludes startup power and storage losses. It cannot tell you which battery will run these devices.'
                : 'If you already have solar, try running flexible devices while your panels generate electricity. Check your meter to see if grid purchases fall.'}
            </p>
            {!outage && (
              <button className="primary" onClick={solar}>
                Estimate solar production
              </button>
            )}
          </>
        )}
      </article>
    </>
  )
}
