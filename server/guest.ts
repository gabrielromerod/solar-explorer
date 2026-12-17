import {
  createHmac,
  randomBytes,
  timingSafeEqual,
  type BinaryLike,
} from 'node:crypto'
import type { Request, Response } from 'express'
import { MongoServerError, type Db } from 'mongodb'
import type { BillReading } from '../shared/contracts/reading.ts'
import { AppError } from './errors.ts'
import { guestLifetime, type Limits, type Visitor } from './limits.ts'

const cookieName = 'solar_guest'
const sign = (secret: BinaryLike, text: string) =>
  createHmac('sha256', secret).update(text).digest('hex')

/** The guest a signed cookie names, or undefined when it was changed. */
export function readGuest(cookies: string | undefined, secret: string) {
  const [, id, signature] =
    cookies?.match(
      new RegExp(
        `(?:^|; *)${cookieName}=([a-f0-9]{32})\\.([a-f0-9]{64})(?:;|$)`,
      ),
    ) ?? []
  return id &&
    timingSafeEqual(Buffer.from(signature!), Buffer.from(sign(secret, id)))
    ? id
    : undefined
}

/** Finds the guest making a request, or starts remembering a new one. */
export function guestOf(
  req: Request,
  res: Response,
  { secret, secure }: { secret: string; secure: boolean },
): Visitor {
  const known = readGuest(req.headers.cookie, secret)
  const id = known ?? randomBytes(16).toString('hex')
  if (!known)
    res.cookie(cookieName, id + '.' + sign(secret, id), {
      httpOnly: true,
      sameSite: 'lax',
      secure,
      maxAge: guestLifetime,
      path: '/api',
    })
  return { kind: 'guest', id, address: req.ip ?? '' }
}

/**
 * Recognizes a bill without storing it. Photos of one bill can be read slightly
 * differently, so this uses only its dates, house number and ZIP code.
 */
export function fingerprint(bill: BillReading, secret: string) {
  const house = bill.address?.match(/^\d+/)?.[0] ?? ''
  return sign(
    secret,
    [bill.startsOn, bill.endsOn, house, bill.zip ?? ''].join('|'),
  )
}

type Guest = { _id: string; bill: string; expiresAt: Date }

/** Lets each guest analyze one bill, as many times as they like. */
export async function createGuests(db: Db, limits: Limits, secret: string) {
  const guests = db.collection<Guest>('guests')
  await guests.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
  return {
    async claim(visitor: Visitor, bill: BillReading, now = new Date()) {
      const mark = fingerprint(bill, secret)
      const check = async () => {
        const guest = await guests.findOne({ _id: visitor.id })
        if (guest && guest.bill !== mark) throw new AppError('guest_limit')
        return Boolean(guest)
      }
      if (await check()) return
      await limits.startGuestAnalysis(visitor, now)
      try {
        await guests.insertOne(
          {
            _id: visitor.id,
            bill: mark,
            expiresAt: new Date(now.getTime() + guestLifetime),
          },
          { writeConcern: { w: 'majority' } },
        )
      } catch (error) {
        // Two requests can arrive together. The first one sets the bill.
        if (!(error instanceof MongoServerError && error.code === 11000))
          throw error
        await check()
      }
    },
  }
}
