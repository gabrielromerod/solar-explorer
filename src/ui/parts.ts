import type { HomeAnswers } from '../../shared/contracts/home'

export type Parts = { solar?: boolean; car?: boolean; battery?: boolean }

/** What the answers say this home has. */
export const partsOf = ({
  hasPanels,
  panelEstimate,
  habits,
}: HomeAnswers): Parts => ({
  solar:
    hasPanels === 'yes'
      ? panelEstimate?.count !== 0
      : Boolean(panelEstimate?.count),
  car: habits.ev === 'yes' || habits.ev === 'planning',
  battery: habits.battery === true,
})
