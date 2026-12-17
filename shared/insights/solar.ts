import { panel } from '../rates/assumptions.ts'

export const kilowattsOf = (panels: number) => (panels * panel.watts) / 1000

/**
 * What this many panels could make in one month of a typical year, in kWh.
 * `perKilowatt` is the production of 1 kW for each month, January first.
 */
export const monthOutput = (
  panels: number,
  perKilowatt: number[],
  month: number,
) => kilowattsOf(panels) * perKilowatt[month - 1]!
