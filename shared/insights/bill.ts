import type { BillReading } from '../contracts/bill.ts'

/**
 * The share of bought electricity used in the expensive evening hours, from 0
 * to 1. It is undefined when the bill doesn't list purchases for each period.
 */
export function eveningShare({ periods }: BillReading) {
  let evening = 0
  let total = 0
  for (const { period, imports } of periods) {
    if (imports === undefined || period.startsWith('tier')) return undefined
    total += imports
    // SCE charges the mid-peak price only in the evening.
    if (period === 'on-peak' || period === 'mid-peak') evening += imports
  }
  return total > 0 ? evening / total : undefined
}
