import {
  reviewHome,
  reviewWrite,
  reviewPath,
  reviewResult,
} from '../shared/contracts/roofReview.ts'
import { signedInPath, signInMinutes, authBase } from '../shared/routes.ts'
import { openDatabase } from './database.ts'
import { createHash, randomBytes } from 'node:crypto'
import { betterAuth } from 'better-auth'
import { magicLink } from 'better-auth/plugins'
import { fromNodeHeaders, toNodeHandler } from 'better-auth/node'
import express, { type Express } from 'express'
import {
  accountMode,
  modePath,
  testPath,
  localLink,
  profilePath,
  profileSchema,
  profileUpdate,
  profileFailure,
} from '../shared/contracts/profile.ts'
import { appOrigin as url } from './origin.ts'
const key = process.env.RESEND_API_KEY
const sender = process.env.MAIL_FROM
if (Boolean(key) !== Boolean(sender))
  throw Error('Configure both RESEND_API_KEY and MAIL_FROM for email sign-in.')
const local =
  !key &&
  process.env.NODE_ENV !== 'production' &&
  new URL(url).hostname === 'localhost'
if (
  process.env.NODE_ENV === 'production' &&
  (!key ||
    !sender ||
    !process.env.BETTER_AUTH_SECRET ||
    !process.env.BETTER_AUTH_URL ||
    !url.startsWith('https://'))
)
  throw Error(
    'Configure HTTPS, Better Auth and email before starting production.',
  )
const links = new Map<string, string>()
const store = await openDatabase(local)
const { profiles, database } = store
export const closeDatabase = store.close
const auth = betterAuth({
  baseURL: url,
  basePath: authBase,
  secret: process.env.BETTER_AUTH_SECRET || randomBytes(32).toString('hex'),
  database,
  plugins: [
    magicLink({
      storeToken: 'hashed',
      expiresIn: signInMinutes * 60,
      sendMagicLink: async ({ email, url }) => {
        if (local && links.has(email)) {
          links.set(email, url)
          return
        }
        if (!key || !sender) throw new Error('Email delivery is not configured')
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          signal: AbortSignal.timeout(10000),
          headers: {
            Authorization: 'Bearer ' + key,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: sender,
            to: [email],
            subject: 'Sign in to Solar Explorer',
            text: `Open this link in the browser where you asked for it. It works once, for ${signInMinutes} minutes. If you didn’t ask for it, ignore this email.\n\nSign in to Solar Explorer: ${url}`,
          }),
        })
        if (!response.ok) throw new Error('Email delivery failed')
      },
    }),
  ],
})
export const requireAccount: express.RequestHandler = async (
  req,
  res,
  next,
) => {
  res.set('Cache-Control', 'no-store')
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  })
  if (!session && req.method === 'GET') return void res.json(null)
  if (!session)
    return void res.status(401).json(profileFailure.parse({ code: 'expired' }))
  res.locals.identity = {
    owner: session.user.id,
    email: session.user.email,
    local,
  }
  next()
}
export function accounts(app: Express) {
  app.get(modePath, (_req, res) => res.json(accountMode.parse({ local })))
  if (local)
    app.post(testPath, async (req, res) => {
      if (req.get('origin') !== url) return void res.sendStatus(403)
      // A browser-local identity keeps different developers' test data separate.
      const token =
        req.headers.cookie?.match(
          /(?:^|; *)solar_local=([a-f0-9]{64})(?:;|$)/,
        )?.[1] ?? randomBytes(32).toString('hex')
      const email =
        createHash('sha256').update(token).digest('hex') + '@example.com'
      if (links.has(email)) return void res.sendStatus(409)
      links.set(email, '')
      try {
        await auth.api.signInMagicLink({
          headers: { origin: url },
          body: { email, callbackURL: signedInPath },
        })
        res.cookie('solar_local', token, {
          httpOnly: true,
          sameSite: 'strict',
          maxAge: 30 * 86400000,
          path: testPath,
        })
        res
          .set('Cache-Control', 'no-store')
          .json(localLink.parse({ url: links.get(email) }))
      } finally {
        links.delete(email)
      }
    })
  app
    .route(profilePath)
    .all(requireAccount)
    .get(async (_req, res) => {
      const identity = res.locals.identity
      res.json(
        profileSchema.parse({
          ...identity,
          ...(await profiles.read(identity.owner)),
        }),
      )
    })
    .put(express.json({ limit: '512kb' }), async (req, res) => {
      if (req.get('origin') !== url) return void res.sendStatus(403)
      const parsed = profileUpdate.safeParse(req.body)
      if (!parsed.success)
        return void res
          .status(400)
          .json(profileFailure.parse({ code: 'invalid' }))
      const { owner, revision, data } = parsed.data
      if (
        owner !== res.locals.identity.owner ||
        !(await profiles.save(owner, revision, data))
      )
        return void res
          .status(409)
          .json(profileFailure.parse({ code: 'conflict' }))
      res.json(
        profileSchema.parse({
          ...res.locals.identity,
          revision: revision + 1,
          data,
        }),
      )
    })
  app.all(authBase + '/*splat', toNodeHandler(auth))
}
