const day = 24 * 60 * 60 * 1000

/** SCE changed prices three times in 2026, so tables need a check each quarter. */
export const maxAge = 120

/** Lists the tables not checked against their source in the last 120 days. */
export function outdated(tables: object, today = new Date()): string[] {
  const found = new Set<string>()
  function look(value: unknown, name: string) {
    if (typeof value !== 'object' || value === null) return
    if ('checkedDate' in value) {
      const age =
        (today.getTime() - Date.parse(String(value.checkedDate))) / day
      if (age > maxAge) found.add('label' in value ? String(value.label) : name)
    }
    for (const [key, child] of Object.entries(value)) look(child, key)
  }
  look(tables, '')
  return [...found]
}
