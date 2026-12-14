import type { Home } from '../shared/contracts/bill.ts'
import type { ChargingRates } from '../shared/contracts/profile.ts'

export function billSchedules(bill?: Home): ChargingRates[] {
  if (!bill) return []
  if (
    bill.peakPrice !== undefined &&
    bill.offPrice !== undefined &&
    /^4\s*[-–]\s*9\s*pm$/i.test(bill.peakWindow)
  )
    return [{ peak: bill.peakPrice, regular: bill.offPrice }]
  if (
    !/^(Southern California Edison|SCE)$/i.test(bill.provider) ||
    !/^TOU-?D-4-9PM$/i.test(bill.rate)
  )
    return []
  const rates = bill.energyRates ?? []
  function cents(season: string, period: string) {
    const row = rates.find(
      (r) =>
        r.season.toLowerCase() === season && r.period.toLowerCase() === period,
    )
    if (!row) return
    const value = (row.delivery + row.generation) * 100
    return value >= 0 ? Number(value.toFixed(5)) : undefined
  }
  const options: ChargingRates[] = []
  const regular = cents('summer', 'off peak')
  for (const [band, label] of [
    ['on peak', 'Summer weekday'],
    ['mid peak', 'Summer weekend'],
  ] as const) {
    const peak = cents('summer', band)
    if (peak !== undefined && regular !== undefined)
      options.push({ label, peak, regular, day: regular })
  }
  const peak = cents('winter', 'mid peak'),
    day = cents('winter', 'super off peak'),
    night = cents('winter', 'off peak')
  if (peak !== undefined && night !== undefined && day !== undefined)
    options.push({ label: 'Winter', peak, regular: night, day })
  const month = Number(bill.month.slice(-2))
  if ((month < 6 || month > 9) && options.at(-1)?.label === 'Winter')
    options.unshift(options.pop()!)
  return options
}
export function daytimeBalance(home: Home) {
  const winter = billSchedules(home).find((r) => r.label === 'Winter')
  const row = home.periods?.find(
    (r) => r.label.toLowerCase() === 'super off peak',
  )
  if (!row || winter?.day === undefined) return
  const surplus = row.exports - row.imports
  return {
    ...row,
    surplus,
    value: (surplus * winter.day) / 100,
    price: winter.day,
  }
}
