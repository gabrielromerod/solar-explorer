import { billMonth, type BillReading } from '../../shared/contracts/bill.ts'

const day = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

/** The billing period, such as "Jul 1 – 30, 2026". */
export const billDates = ({ startsOn, endsOn }: BillReading) =>
  day.formatRange(new Date(startsOn), new Date(endsOn))

/** Part of a month such as "2026-07". */
export const monthText = (month: string, options: Intl.DateTimeFormatOptions) =>
  new Date(month + '-01').toLocaleDateString('en-US', {
    ...options,
    timeZone: 'UTC',
  })
export const fullMonth = (month: string) =>
  monthText(month, { month: 'long', year: 'numeric' })

/** The month a bill ends in, such as "July 2026". */
export const monthName = (bill: BillReading) => fullMonth(billMonth(bill))

/** Bought from SCE, or the net use when the bill doesn't separate it. */
export function billUse({ imports, net }: BillReading) {
  if (imports !== undefined)
    return { label: 'Bought from SCE', value: Math.round(imports) + ' kWh' }
  if (net !== undefined)
    return { label: 'Bought minus sent', value: Math.round(net) + ' kWh' }
}

export const kwh = (value: number) =>
  value.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' kWh'
