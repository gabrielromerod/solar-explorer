// Synthetic homes for the insight tests.
import { parseBill } from '../bill/parseBill.ts'
import { textOf } from '../bill/samples.mjs'
import { noApproval, noHabits } from './nem.ts'

export const billOf = (name, changes = {}) => ({
  ...parseBill(textOf(name)),
  ...changes,
})

/** 1 kW that makes the same on every day of a month, all from 8 am to 4 pm. */
export const production = {
  monthly: [100, 105, 140, 155, 165, 170, 175, 165, 145, 120, 100, 90],
  typicalDays: Array.from({ length: 12 }, () =>
    Array.from({ length: 24 }, (_, hour) =>
      hour >= 8 && hour < 15 ? 4.5 / 7 : 0,
    ),
  ),
}

export const panels = (count, status = 'confirmed') => ({
  count,
  status,
  source: 'user',
})

export const answersWith = ({ habits = {}, approval = {}, ...rest } = {}) => ({
  hasPanels: 'no',
  panelEstimate: null,
  ...rest,
  approval: { ...noApproval, ...approval },
  habits: { ...noHabits, ...habits },
})
export const solarWith = (changes) =>
  answersWith({ hasPanels: 'yes', panelEstimate: panels(18), ...changes })

/**
 * A 2026 Honda Prologue FWD, only to check the rules with a real car. The app
 * never names one. Charging losses make the wall use higher than the pack's.
 */
export const prologue = {
  kwhPerMile: 0.33,
  packKwh: 85,
  rangeMiles: 308,
  source: 'https://www.fueleconomy.gov/feg/Find.do?action=sbs&id=50208',
}
