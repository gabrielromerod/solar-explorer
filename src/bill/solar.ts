import type { Home } from '../../shared/contracts/bill.ts'
import type { SolarVersion } from '../../shared/contracts/reading.ts'

/**
 * Looks for solar on a bill. Notices about solar go to every customer, so the
 * bill must also show electricity sent to SCE or a net metering charge table.
 */
export function solarOnBill(
  text: string,
  facts: Partial<Home>,
): { hasSolar: boolean; program: SolarVersion | null } {
  const hasSolar =
    Boolean(facts.exports) || Boolean(facts.generation) || !!facts.nemCharges
  if (!hasSolar) return { hasSolar, program: null }
  if (/\bsolar billing plan\b/i.test(text))
    return { hasSolar, program: 'solar-billing' }
  const netMetering = /\bnet energy metering\b/i.test(text)
  const nonbypassable = /\bnon-?bypassable charges\b/i.test(text)
  return { hasSolar, program: netMetering && nonbypassable ? 'nem2' : null }
}
