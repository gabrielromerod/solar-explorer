import type { BillReading } from '../../shared/contracts/bill.ts'

const day = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

/** The billing period, such as "Jul 1 – 30, 2026". */
export const billDates = ({ startsOn, endsOn }: BillReading) =>
  day.formatRange(new Date(startsOn), new Date(endsOn))

const month = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

/** The month a bill ends in, such as "July 2026". */
export const monthName = ({ endsOn }: BillReading) =>
  month.format(new Date(endsOn))

/** Bought from SCE, or the net use when the bill doesn't separate it. */
export function billUse({ imports, net }: BillReading) {
  if (imports !== undefined)
    return { label: 'Bought from SCE', value: Math.round(imports) + ' kWh' }
  if (net !== undefined)
    return { label: 'Bought minus sent', value: Math.round(net) + ' kWh' }
}

export const cents = (price: number) => (price * 100).toFixed(1) + '¢'
export const kwh = (value: number) =>
  value.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' kWh'
