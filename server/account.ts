import { signedInPath, signInMinutes, authBase } from '../shared/routes.ts'
import { createHash, randomBytes } from 'node:crypto'
import { betterAuth } from 'better-auth'
import { magicLink } from 'better-auth/plugins'
import { fromNodeHeaders, toNodeHandler } from 'better-auth/node'
import express, { type Express, type Request, type Response } from 'express'
import {
  accountMode,
  modePath,
  testPath,
  localLink,
  profilePath,
  profileSchema,
  profileUpdate,
} from '../shared/contracts/profile.ts'
import { AppError } from './errors.ts'
import { guestOf } from './guest.ts'
import type { Visitor } from './limits.ts'
import {
  appOrigin as url,
  localAccounts as local,
  mail,
  production,
  secret,
} from './settings.ts'
import { adapter, profiles } from './store.ts'

const links = new Map<string, string>()
const auth = betterAuth({
  baseURL: url,
  basePath: authBase,
  secret,
  database: adapter,
  plugins: [
    magicLink({
      storeToken: 'hashed',
      expiresIn: signInMinutes * 60,
      sendMagicLink: async ({ email, url }) => {
        if (local && links.has(email)) {
          links.set(email, url)
          return
        }
        if (!mail) throw new Error('Email delivery is not configured')
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          signal: AbortSignal.timeout(10000),
          headers: {
            Authorization: 'Bearer ' + mail.key,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: mail.from,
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

const sessionOf = (req: Request) =>
  auth.api.getSession({ headers: fromNodeHeaders(req.headers) })

/** The signed-in account making a request, or a guest. */
export async function visitorOf(req: Request, res: Response): Promise<Visitor> {
  const session = await sessionOf(req)
  return session
    ? { kind: 'account', id: session.user.id, address: req.ip ?? '' }
    : guestOf(req, res, { secret, secure: production })
}

export const requireAccount: express.RequestHandler = async (
  req,
  res,
  next,
) => {
  const session = await sessionOf(req)
  if (!session && req.method === 'GET') return void res.json(null)
  if (!session) throw new AppError('signed_out')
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
      // A browser-local identity keeps different developers' test data separate.
      const token =
        req.headers.cookie?.match(
          /(?:^|; *)solar_local=([a-f0-9]{64})(?:;|$)/,
        )?.[1] ?? randomBytes(32).toString('hex')
      const email =
        createHash('sha256').update(token).digest('hex') + '@example.com'
      if (links.has(email)) throw new AppError('changed_elsewhere')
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
        res.json(localLink.parse({ url: links.get(email) }))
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
      const parsed = profileUpdate.safeParse(req.body)
      if (!parsed.success) throw new AppError('invalid_request')
      const { owner, revision, data } = parsed.data
      if (
        owner !== res.locals.identity.owner ||
        !(await profiles.save(owner, revision, data))
      )
        throw new AppError('changed_elsewhere')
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
