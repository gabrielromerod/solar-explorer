import { signInEmail } from './signInEmail.ts'
import { signedInPath, signInMinutes, authBase } from '../shared/routes.ts'
import { createHash, randomBytes } from 'node:crypto'
import { betterAuth } from 'better-auth'
import { getSessionCookie } from 'better-auth/cookies'
import { magicLink } from 'better-auth/plugins'
import { fromNodeHeaders, toNodeHandler } from 'better-auth/node'
import express, { type Express, type Request, type Response } from 'express'
import {
  accountMode,
  accountPath,
  localLink,
  modePath,
  sessionPath,
  testDomain,
  testPath,
} from '../shared/contracts/account.ts'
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
import { adapter, db, homes, limits } from './store.ts'

const links = new Map<string, string>()
const auth = betterAuth({
  baseURL: url,
  basePath: authBase,
  secret,
  database: adapter,
  session: { expiresIn: 7 * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
  advanced: {
    useSecureCookies: production,
    defaultCookieAttributes: { httpOnly: true, sameSite: 'lax' },
  },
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
        await limits.reserveEmail()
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
            ...signInEmail(url),
          }),
        })
        if (!response.ok) throw new Error('Email delivery failed')
      },
    }),
  ],
})

function sessionOf(req: Request) {
  // Cookie-only authentication. A token must still pass Better Auth validation.
  const headers = fromNodeHeaders(req.headers)
  return getSessionCookie(headers) ? auth.api.getSession({ headers }) : null
}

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
  if (!session) throw new AppError('signed_out')
  res.locals.owner = session.user.id
  next()
}

/**
 * Removes everything kept for an account. The user goes last, so a person can
 * sign in and try again if something fails halfway.
 */
async function deleteAccount({ id, email }: { id: string; email: string }) {
  await homes.forget(id)
  await limits.forget(id)
  // These two are from the first version of the app.
  await db.collection<{ _id: string }>('solar_profiles').deleteOne({ _id: id })
  await db.collection('roof_reviews').deleteMany({ '_id.owner': id })
  await db.collection('verification').deleteMany({
    value: { $regex: RegExp.escape(`"email":${JSON.stringify(email)}`) },
  })
  const { internalAdapter } = await auth.$context
  await internalAdapter.deleteUser(id)
}

export function accounts(app: Express) {
  app.delete(accountPath, async (req, res) => {
    const session = await sessionOf(req)
    if (!session) throw new AppError('signed_out')
    await deleteAccount(session.user)
    res.sendStatus(204)
  })
  app.get(modePath, (_req, res) => res.json(accountMode.parse({ local })))
  if (local)
    app.post(testPath, async (req, res) => {
      // A browser-local identity keeps different developers' test data separate.
      const token =
        req.headers.cookie?.match(
          /(?:^|; *)solar_local=([a-f0-9]{64})(?:;|$)/,
        )?.[1] ?? randomBytes(32).toString('hex')
      const email =
        createHash('sha256').update(token).digest('hex') + testDomain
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
  app.get(sessionPath, (req, res, next) => {
    if (getSessionCookie(fromNodeHeaders(req.headers))) return next()
    res.json(null)
  })
  app.all(authBase + '/*splat', toNodeHandler(auth))
}
