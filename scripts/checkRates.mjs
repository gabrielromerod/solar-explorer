// Prints a reminder. Old prices don't fail the check, because the fix is to
// read the tariff again, not to change code.
import { maxAge, outdated } from '../shared/rates/age.ts'
import * as assumptions from '../shared/rates/assumptions.ts'
import * as sce from '../shared/rates/sce.ts'

const old = outdated({ ...sce, ...assumptions })
if (old.length)
  console.warn(
    `Not checked in over ${maxAge} days: ${old.join(', ')}. Compare shared/rates/ with each source, then update checkedDate.`,
  )
