import { homeSchema, type Home } from '../shared/contracts/bill.ts'

export const questions = {
  zip: {
    title: 'Where is your home?',
    label: 'Full home address',
    type: 'text',
  },
  month: {
    title: 'Which month is this bill for?',
    label: 'Billing month',
    type: 'month',
  },
  kwh: {
    title: 'How much electricity did you buy?',
    label: 'Grid purchases (kWh)',
    type: 'number',
  },
  cost: {
    title: 'How much do you owe?',
    label: 'Amount due ($)',
    type: 'number',
  },
  rate: {
    title: 'What’s your rate plan?',
    label: 'Rate plan (optional)',
    type: 'text',
  },
  peak: {
    title: 'How much did you use at peak times?',
    label: 'Peak usage (kWh)',
    type: 'number',
  },
}
export type Question = {
  index: number
  field: keyof typeof questions
  hint: string
}
export function resolveBills(
  records: Partial<Home>[],
  existing: Home[],
): { homes: Home[] } | { question: Question } {
  const months = new Set(existing.map((home) => home.month))
  const homes: Home[] = []
  for (const [index, record] of records.entries()) {
    const row = { ...record }
    // Net consumption alone can hide power sent back to the grid.
    if (
      row.kwh === undefined &&
      row.net !== undefined &&
      row.exports !== undefined
    ) {
      row.kwh = Number((row.net + row.exports).toFixed(6))
    }

    const missing = (field: Question['field'], hint: string) => ({
      question: { field, index, hint },
    })
    if (!homeSchema.shape.zip.safeParse(row.zip).success)
      return missing('zip', 'Include the street, city, state and ZIP code.')
    if (!homeSchema.shape.month.safeParse(row.month).success)
      return missing('month', 'Use the month when the billing period ended.')
    if (months.has(row.month!))
      return missing(
        'month',
        'This month is already included. Check the date or go back to remove the duplicate.',
      )
    if (!homeSchema.shape.kwh.safeParse(row.kwh).success)
      return missing(
        'kwh',
        'We couldn’t read the kWh you bought from the grid.',
      )
    if (!homeSchema.shape.cost.safeParse(row.cost).success)
      return missing('cost', 'Look for the total amount due on the first page.')
    if (row.peak !== undefined && (row.peak < 0 || row.peak > row.kwh!))
      return missing('peak', 'Peak use can’t exceed total grid purchases.')
    if (
      row.rate === undefined &&
      row.peakPrice === undefined &&
      !row.energyRates?.length
    )
      return missing('rate', 'Choose the plan shown on your bill.')
    const home = homeSchema.parse({
      address: '',
      provider: '',
      period: '',
      due: '',

      history: [],
      ...row,
      rate: row.rate ?? '',
      peakWindow:
        row.peakWindow ||
        (/4-9PM$/i.test(row.rate ?? '')
          ? '4–9 pm'
          : /5-8PM$/i.test(row.rate ?? '')
            ? '5–8 pm'
            : ''),
    })
    months.add(home.month)
    homes.push(home)
  }
  return { homes }
}
