import type { AnalysisRequest, Insight } from '../contracts/analysis.ts'
import type { HomeAnswers } from '../contracts/home.ts'
import { planning } from '../rates/assumptions.ts'
import { rateRules, upgradeRules } from './ahead.ts'
import { creditRules, solarRules } from './credits.ts'
import { hasPanels, noApproval, noHabits, programFor } from './nem.ts'
import { carRules, savingRules } from './saving.ts'
import { compareUpgrades } from './upgrades.ts'
import { whyRules } from './why.ts'

const noAnswers: HomeAnswers = {
  hasPanels: null,
  panelEstimate: null,
  approval: noApproval,
  habits: noHabits,
}

/** Runs every rule. A rule without the data it needs says nothing. */
export function analyze({
  bill,
  earlierBills,
  answers,
  production,
  planes,
}: AnalysisRequest): Insight[] {
  const bills = [
    ...earlierBills.filter(({ endsOn }) => endsOn < bill.endsOn),
  ].sort((a, b) => a.endsOn.localeCompare(b.endsOn))
  const why = whyRules(bill, bills.at(-1))
  // Until the questions are answered, only the bill can say something.
  if (!answers) return [...why, ...rateRules([...bills, bill])]
  const known = { ...noAnswers, ...answers }
  const solar = hasPanels(known)
  const program = programFor(bill, known)
  const saver = { bill, habits: known.habits, solar, program }
  const car = carRules(saver)
  const planned = car.find(({ id }) => id === 'E4')?.values.night
  return [
    ...why,
    ...savingRules(saver),
    ...car,
    ...(solar
      ? [
          ...creditRules(bill, program, known),
          ...solarRules(bill, known, production, planes),
        ]
      : []),
    ...upgradeRules(
      compareUpgrades({
        bill,
        earlierBills: bills,
        answers: known,
        production,
        planes,
      }),
      solar,
    ),
    ...rateRules([...bills, bill], planned),
  ]
}

/** Savings worth their own item, largest first, and the sum of the rest. */
export function groupSavings(insights: Insight[]) {
  const savings = insights
    .filter(({ values }) => values.saving !== undefined)
    .sort((a, b) => b.values.saving! - a.values.saving!)
  const own = savings.filter(
    ({ values }) => values.saving! >= planning.ownSaving,
  )
  const small = savings.slice(own.length)
  return {
    own,
    small,
    rest: small.reduce((sum, { values }) => sum + values.saving!, 0),
  }
}
