export const yesNo = [
  ['yes', 'Yes'],
  ['no', 'No'],
] as const
export const toYesNo = (value: boolean | null) =>
  value === null ? null : value ? 'yes' : 'no'
