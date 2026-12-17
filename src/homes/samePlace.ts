/** Reads the parts of an address that tell two homes apart. */
function partsOf(address: string) {
  const text = address
    .toUpperCase()
    .replace(/[.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const [, number, street] =
    text.match(/^(\S*\d\S*) (?:(?:[NSEW]|NORTH|SOUTH|EAST|WEST) )?(\S+)/) ?? []
  return {
    text,
    number,
    street,
    unit: text.match(/(?:#|\b(?:APT|UNIT|STE|SPC)\b) ?#? ?([\w-]+)/)?.[1],
    zip: text.match(/\b(\d{5})(?:-\d{4})?$/)?.[1],
  }
}

/**
 * Whether two addresses are the same home. SCE, Google and people write them
 * differently, so this compares the number, street, unit and ZIP code.
 */
export function samePlace(a: string, b: string) {
  const [one, two] = [partsOf(a), partsOf(b)]
  if (one.text === two.text) return true
  return (
    one.number !== undefined &&
    one.zip !== undefined &&
    one.number === two.number &&
    one.street === two.street &&
    one.unit === two.unit &&
    one.zip === two.zip
  )
}
