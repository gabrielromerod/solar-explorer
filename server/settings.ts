import { randomBytes } from 'node:crypto'

const { env } = process
export const production = env.NODE_ENV === 'production'
/** Where the built website is. Browser tests use their own build. */
export const pagesFolder = env.PAGES_FOLDER || 'dist'
export const appOrigin = new URL(env.BETTER_AUTH_URL || 'http://localhost:5173')
  .origin

const mailKey = env.RESEND_API_KEY
const mailFrom = env.MAIL_FROM
if (Boolean(mailKey) !== Boolean(mailFrom))
  throw Error('Configure both RESEND_API_KEY and MAIL_FROM for email sign-in.')
export const mail =
  mailKey && mailFrom ? { key: mailKey, from: mailFrom } : undefined

if (
  production &&
  (!mail ||
    !env.BETTER_AUTH_SECRET ||
    !env.BETTER_AUTH_URL ||
    !appOrigin.startsWith('https://'))
)
  throw Error(
    'Configure HTTPS, Better Auth and email before starting production.',
  )

/** Signs sessions and guest cookies. Without one, they end at a restart. */
export const secret = env.BETTER_AUTH_SECRET || randomBytes(32).toString('hex')

/** On a developer's computer without email, a test account signs in instead. */
export const localAccounts =
  !mail && !production && new URL(appOrigin).hostname === 'localhost'
