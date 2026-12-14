import BillHistory from './BillHistory'
import type { Home } from '../shared/contracts/bill'
import ActualReport from './ActualReport'
type Props = {
  home: Home
  edit: (prices?: boolean) => void
  routine?: import('./insights').Routine
  bills: Home[]
  removeBill: (month: string) => void
  onEV: (rates: import('../shared/contracts/profile').ChargingRates) => void
  onBill: () => void
  onSave: () => void
  onReset: () => void
  onPersonalize: () => void
}
export default function EnergyReport({
  home,
  edit,
  routine,
  bills,
  removeBill,
  onEV,
  onBill,
  onSave,
  onReset,
  onPersonalize,
}: Props) {
  return (
    <>
      <div className="reportTitle">
        <div className="row">
          <small>
            {home.month} · {home.provider || 'Electricity bill'}
          </small>
          <button onClick={onSave}>Save report</button>
        </div>
        <h1>Your energy report</h1>
      </div>
      <ActualReport onEV={onEV} home={home} routine={routine} edit={edit} />
      {bills.length > 1 && (
        <details className="comparisons">
          <summary>Compare {bills.length} bills</summary>
          <BillHistory homes={bills} remove={removeBill} />
        </details>
      )}
      <div className="reportActions">
        <button onClick={onReset}>Start over</button>
        <button onClick={onBill}>+ Add another bill</button>
        <button className="primary" onClick={onPersonalize}>
          Explore other goals →
        </button>
      </div>
    </>
  )
}
