import type { HomeAnswers } from '../../shared/contracts/home'

export type Parts = { solar?: boolean; car?: boolean; battery?: boolean }

/** What the answers say this home has. */
export const partsOf = ({
  hasPanels,
  panelCount,
  habits,
}: HomeAnswers): Parts => ({
  solar: hasPanels === 'yes' ? panelCount !== 0 : Boolean(panelCount),
  car: habits.ev === 'yes' || habits.ev === 'planning',
  battery: habits.battery === true,
})
