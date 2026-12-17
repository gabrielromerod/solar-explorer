import type {
  Approval,
  Habits,
  HomeAnswers,
  SolarProgram,
} from '../contracts/home.ts'
import type { BillReading, SolarVersion } from '../contracts/bill.ts'

export const noApproval: Approval = {
  approved: null,
  appliedInTime: null,
  movedInFirst: null,
  livedHereSince: null,
}

export const noHabits: Habits = {
  airConditioning: false,
  dryerLoads: 0,
  dishwasherRuns: 0,
  ev: null,
  weeklyMiles: null,
  charging: null,
  battery: null,
}

/**
 * Works out the credit rules from the answers, or returns null while one is
 * missing. The application date decides between NEM 2 and the Solar Billing Plan.
 */
export function decideProgram(answers: Approval): SolarProgram | null {
  const { approved, appliedInTime, movedInFirst, livedHereSince } = answers
  const known = (version: SolarVersion): SolarProgram => ({
    version,
    decidedBy: 'answer',
  })
  if (approved === null) return null
  if (approved === 'before-2017') return known('nem1')
  if (approved === '2017-2023') return known('nem2')
  if (approved === 'after-2023')
    return appliedInTime === null
      ? null
      : known(appliedInTime ? 'nem2' : 'solar-billing')
  if (movedInFirst === null || livedHereSince === null) return null
  // Panels are newer than the move, so a recent move means recent panels.
  if (movedInFirst && livedHereSince === 'after-2023')
    return known('solar-billing')
  // Panels are older than the move, so an early move means early panels.
  if (!movedInFirst && livedHereSince === 'before-2017') return known('nem1')
  return { version: 'nem2', decidedBy: 'assumed' }
}

/** Whether a home has panels, as far as the answers say. */
export const hasPanels = ({
  hasPanels,
  panelEstimate,
}: Pick<HomeAnswers, 'hasPanels' | 'panelEstimate'>) =>
  hasPanels !== 'no' && panelEstimate?.count !== 0

/** The credit rules for a home. The bill wins over a remembered date. */
export function programFor(
  bill: BillReading | null,
  answers: HomeAnswers,
): SolarProgram | null {
  if (!hasPanels(answers)) return null
  return bill?.program
    ? { version: bill.program, decidedBy: 'bill' }
    : decideProgram(answers.approval)
}
