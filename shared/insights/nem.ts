import { z } from 'zod'

export const solarVersion = z.enum(['nem1', 'nem2', 'solar-billing'])
export type SolarVersion = z.infer<typeof solarVersion>

export const era = z.enum(['before-2017', '2017-2023', 'after-2023'])

/** What a person remembers about when SCE approved their solar. */
export const approvalSchema = z.strictObject({
  approved: z.enum([...era.options, 'unsure']).nullable(),
  appliedInTime: z.boolean().nullable(),
  movedInFirst: z.boolean().nullable(),
  livedHereSince: era.nullable(),
})
export type Approval = z.infer<typeof approvalSchema>

export const noApproval: Approval = {
  approved: null,
  appliedInTime: null,
  movedInFirst: null,
  livedHereSince: null,
}

export type SolarProgram = {
  version: SolarVersion
  decidedBy: 'bill' | 'answer' | 'assumed'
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
