import { createHmac } from 'node:crypto'
import type { Collection, Db } from 'mongodb'
import { limitMessage, unavailable } from '../shared/contracts/error.ts'
import { AppError } from './errors.ts'

/** Someone using the app, signed in or not. */
export type Visitor = { kind: 'guest' | 'account'; id: string; address: string }

export type Service = 'photo' | 'roof' | 'address' | 'production'

type Allowance = {
  guest: number
  /** Most guest allowances cover the whole visit, not one day. */
  guestDaily?: boolean
  account: number
  app: number
  appWindow: 'hour' | 'day'
}

/** Section 7.8 of the plan. Account allowances reset every day. */
const allowances: Record<Service, Allowance> = {
  photo: { guest: 3, account: 20, app: 300, appWindow: 'day' },
  roof: { guest: 3, account: 10, app: 300, appWindow: 'day' },
  address: { guest: 5, account: 20, app: 100, appWindow: 'day' },
  production: {
    guest: 20,
    guestDaily: true,
    account: 60,
    app: 900,
    appWindow: 'hour',
  },
}
const guestAnalysesPerMinute = 5
/** Guests behind one address, such as a family, share this many allowances. */
const guestsPerAddress = 5

const hour = 60 * 60 * 1000
/** How long a guest is remembered. Browsers drop cookies after 400 days. */
export const guestLifetime = 400 * 24 * hour

const pacificDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Los_Angeles',
  dateStyle: 'short',
})

/** The current day in California, or the current hour, and when it ends. */
export function windowAt(now: Date, size: 'hour' | 'day') {
  let end = (Math.floor(now.getTime() / hour) + 1) * hour
  if (size === 'hour') return { name: now.toISOString().slice(0, 13), end }
  const name = pacificDay.format(now)
  while (pacificDay.format(end) === name) end += hour
  return { name, end }
}

type Use = { _id: string; used: number; expiresAt: Date }

/** Uses one of a limited number, unless all are gone. Safe to call at once. */
async function take(
  uses: Collection<Use>,
  id: string,
  limit: number,
  end: number,
) {
  const used = { $ifNull: ['$used', 0] }
  const before = await uses.findOneAndUpdate(
    { _id: id },
    [
      {
        $set: {
          used: { $min: [{ $add: [used, 1] }, limit] },
          expiresAt: { $ifNull: ['$expiresAt', new Date(end)] },
        },
      },
    ],
    {
      upsert: true,
      returnDocument: 'before',
      writeConcern: { w: 'majority' },
    },
  )
  return (before?.used ?? 0) < limit
}

type Options = {
  secret: string
  /** Off during development, where everyone has the same address. */
  countAddresses: boolean
}

/**
 * Counts what each visitor and the whole app may still use. `shared` is one
 * database for every environment, because they all spend the same provider keys.
 */
export async function createLimits(
  db: Db,
  shared: Db,
  { secret, countAddresses }: Options,
) {
  const visitors = db.collection<Use>('limits')
  const app = shared.collection<Use>('limits')
  await Promise.all(
    [visitors, app].map((uses) =>
      uses.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    ),
  )
  const hash = (text: string) =>
    createHmac('sha256', secret).update(text).digest('hex').slice(0, 32)

  async function daily(id: string, limit: number, now: Date) {
    const { name, end } = windowAt(now, 'day')
    if (await take(visitors, id + ':' + name, limit, end)) return
    const retryAfter = Math.ceil((end - now.getTime()) / 1000)
    throw new AppError('too_many_requests', {
      message: limitMessage(retryAfter),
      retryAfter,
    })
  }

  return {
    /** Uses one of this visitor's tries. */
    async spend(service: Service, visitor: Visitor, now = new Date()) {
      const { guest, guestDaily, account } = allowances[service]
      const id = `${visitor.kind}:${visitor.id}:${service}`
      if (visitor.kind === 'account') return daily(id, account, now)
      if (countAddresses)
        await daily(
          `address:${hash(visitor.address)}:${service}`,
          guest * guestsPerAddress,
          now,
        )
      if (guestDaily) return daily(id, guest, now)
      if (!(await take(visitors, id, guest, now.getTime() + guestLifetime)))
        throw new AppError('guest_limit', {
          message:
            'You’ve used your free tries. Create a free account to keep going.',
        })
    },

    /** Uses one of the calls the whole app may make to a provider. */
    async reserve(service: Service, now = new Date()) {
      const { app: limit, appWindow } = allowances[service]
      const { name, end } = windowAt(now, appWindow)
      if (!(await take(app, `app:${service}:${name}`, limit, end)))
        throw new AppError('service_unavailable', {
          message: unavailable[service],
          cause: `The app's ${service} limit is used up for this ${appWindow}.`,
        })
    },

    // Reserve before sending, even if delivery later fails. At most 2,790
    // attempts in any 31 UTC calendar days across all app processes.
    async reserveEmail(now = new Date()) {
      const day = now.toISOString().slice(0, 10)
      const end = Date.parse(day) + 24 * hour
      if (!(await take(app, 'app:email:' + day, 90, end)))
        throw new AppError('service_unavailable', {
          message: 'Sign-in emails are unavailable today. Try again tomorrow.',
        })
    },

    async startGuestAnalysis(visitor: Visitor, now = new Date()) {
      if (!countAddresses) return
      // A busy shared network should never lock out a household until midnight.
      const minute = Math.floor(now.getTime() / 60000)
      const end = (minute + 1) * 60000
      const id = `address:${hash(visitor.address)}:analysis:minute:${minute}`
      if (!(await take(visitors, id, guestAnalysesPerMinute, end))) {
        throw new AppError('too_many_requests', {
          message:
            'Several bills were started on this network. Try again in a minute.',
          retryAfter: Math.ceil((end - now.getTime()) / 1000),
        })
      }
    },

    async forget(accountId: string) {
      await visitors.deleteMany({
        _id: { $gte: `account:${accountId}:`, $lt: `account:${accountId};` },
      })
    },
  }
}
export type Limits = Awaited<ReturnType<typeof createLimits>>
