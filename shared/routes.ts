export const paths = {
  welcome: '/',
  start: '/bill',
  review: '/bill/files',
  reading: '/bill/reading',
  confirmHome: '/bill/home',
  question: '/bill/details',
  manual: '/bill/manual',
  report: '/report',
  goal: '/report/goals',
  appliance: '/report/appliance',
  hours: '/report/hours',
  timing: '/report/timing',
  ev: '/ev',
  solarHome: '/solar',
  solar: '/solar/roof',
  grid: '/grid',
  outage: '/outage',
} as const
export type Stage = keyof typeof paths
export const stages = Object.keys(paths) as Stage[]

export const signedInPath = '/signed-in'
export const authBase = '/api/auth'
export const authPaths = {
  signIn: authBase + '/sign-in/magic-link',
  verify: authBase + '/magic-link/verify',
  signOut: authBase + '/sign-out',
} as const

export const routes = {
  bill: '/',
  address: '/start/address',
  roof: '/start/roof',
  solar: '/start/solar',
  habits: '/start/habits',
  today: '/summary',
  yourBill: '/summary/bill',
  yourSolar: '/summary/solar',
  upgrades: '/summary/upgrades',
  homes: '/homes',
  home: '/homes/:id',
  signIn: '/sign-in',
  signedIn: signedInPath,
  account: '/account',
  terms: '/terms',
} as const
