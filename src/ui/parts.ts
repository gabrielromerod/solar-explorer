import type { Draft } from '../draft/draft'

export type Parts = { solar?: boolean; car?: boolean; battery?: boolean }

/** What the answers say this home has. */
export const partsOf = ({ hasPanels, panelCount, habits }: Draft): Parts => ({
  solar: hasPanels === 'yes' ? panelCount !== 0 : Boolean(panelCount),
  car: habits.ev === 'yes' || habits.ev === 'planning',
  battery: habits.battery === true,
})
