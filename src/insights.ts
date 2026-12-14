import type { Home } from '../shared/contracts/bill.ts'
import type { z } from 'zod'
import type { routineSchema } from '../shared/contracts/profile.ts'
export type Routine = z.infer<typeof routineSchema>
export function pricePairs(home: Home) {
  if (home.peakPrice !== undefined && home.offPrice !== undefined)
    return [
      {
        season: 'Your plan',
        period: 'Peak',
        high: home.peakPrice / 100,
        low: home.offPrice / 100,
      },
    ]
  const rates = home.energyRates ?? []
  return rates.flatMap((row) => {
    if (!/^(on|mid) peak$/i.test(row.period)) return []
    const off = rates.find(
      (r) => r.season === row.season && /^off peak$/i.test(r.period),
    )
    return off
      ? [
          {
            season: row.season,
            period: row.period === 'mid peak' ? 'Mid-peak' : 'Peak',
            high: row.delivery + row.generation,
            low: off.delivery + off.generation,
          },
        ]
      : []
  })
}
export function advice(home: Home, routine?: Routine) {
  const pairs = pricePairs(home)
  const window = home.peakWindow
  if (pairs.some((p) => p.high <= p.low))
    return 'Off-peak hours aren’t always cheaper on this bill. Try using less electricity per cycle.'
  if (!window)
    return 'Check whether your utility charges more at certain hours before changing your schedule.'
  if (routine?.timing === 'Never')
    return (
      'You already avoid peak hours with your ' +
      routine.device +
      '. Keep that schedule.'
    )
  if (home.peak === 0)
    return 'You bought no power during peak hours. Keep your current schedule.'
  if (routine && routine.hours === 24)
    return (
      'Your ' +
      routine.device +
      ' runs all day. Check whether it needs to run continuously.'
    )
  if (!pairs.length)
    return (
      'Check if running your ' +
      (routine?.device ?? 'appliances') +
      ' outside ' +
      window +
      ' costs less. Add your prices below to compare.'
    )
  if (routine?.device === 'air conditioner')
    return (
      'Try cooling your home before ' +
      window +
      ' so the AC runs less during peak hours.'
    )
  if (!routine)
    return 'Try moving one chore outside ' + window + ' to a cheaper time.'
  return (
    'Try running your ' +
    routine.device +
    ' outside ' +
    window +
    ' when off-peak prices apply.'
  )
}
