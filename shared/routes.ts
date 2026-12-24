export const signedInPath = '/signed-in'
/** How long an emailed sign-in link works. */
export const signInMinutes = 5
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
  yourHome: '/summary/home',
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

/** Addresses of the old journeys. They open the start page. */
export const retiredPaths = [
  '/bill{/*rest}',
  '/report{/*rest}',
  '/solar{/*rest}',
  '/ev',
  '/grid',
  '/outage',
]
