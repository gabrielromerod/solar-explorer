import express from 'express'
import { MongoServerError, type Db } from 'mongodb'
import {
  billMonth,
  billReading,
  type BillReading,
} from '../shared/contracts/bill.ts'
import {
  confirmedCount,
  homeBillParams,
  homeBillPath,
  homeList,
  isGoogleEstimate,
  homeParams,
  homePath,
  homesPath,
  homeUpdate,
  maxBills,
  maxHomes,
  savedHome,
  type HomeUpdate,
  type SavedHome,
} from '../shared/contracts/home.ts'
import type { RequestHandler } from 'express'
import { AppError } from './errors.ts'

export type HomeRow = Omit<SavedHome, 'id'> & {
  _id: string
  owner: string
}

const missing = () =>
  new AppError('not_found', {
    message:
      'We couldn’t find that home. It may have been deleted, or it belongs to another account.',
  })

/**
 * Homes saved before December 17, 2026 had a confirmed `panelCount`, and some
 * an estimate without a source. The count stays and the estimate is dropped.
 */
function currentAnswers(
  answers: HomeRow['answers'] & { panelCount?: unknown },
) {
  if (!('panelCount' in answers))
    return isGoogleEstimate(answers.panelEstimate)
      ? { ...answers, panelEstimate: null }
      : answers
  const { panelCount, ...rest } = answers
  return {
    ...rest,
    panelEstimate:
      typeof panelCount === 'number' ? confirmedCount(panelCount) : null,
  }
}

const toHome = ({ _id, owner: _owner, ...home }: HomeRow) =>
  savedHome.parse({
    id: _id,
    ...home,
    answers: currentAnswers(home.answers),
  })

/** Saved homes. Every function finds a home only for the account that owns it. */
export async function createHomes(db: Db) {
  const homes = db.collection<HomeRow>('homes')
  await homes.createIndex({ owner: 1 })
  const majority = { writeConcern: { w: 'majority' } } as const

  async function find(owner: string, id: string) {
    const row = await homes.findOne({ _id: id, owner })
    if (!row) throw missing()
    return row
  }

  async function create(owner: string, id: string, update: HomeUpdate) {
    if ((await homes.countDocuments({ owner })) >= maxHomes)
      throw new AppError('invalid_request', {
        message: `You can save up to ${maxHomes} homes. Delete one to add another.`,
      })
    const row: HomeRow = {
      _id: id,
      owner,
      ...update,
      revision: 1,
      bills: [],
    }
    try {
      await homes.insertOne(row, majority)
    } catch (error) {
      if (!(error instanceof MongoServerError && error.code === 11000))
        throw error
      // Someone else's home is reported as missing, never as existing.
      await find(owner, id)
      throw new AppError('changed_elsewhere', { cause: error })
    }
    return toHome(row)
  }

  /** Changes the bills, and tries again if another tab saved first. */
  async function changeBills(
    owner: string,
    id: string,
    change: (bills: BillReading[]) => BillReading[],
  ) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const { revision, bills } = await find(owner, id)
      const row = await homes.findOneAndUpdate(
        { _id: id, owner, revision },
        { $set: { bills: change(bills) }, $inc: { revision: 1 } },
        { returnDocument: 'after', ...majority },
      )
      if (row) return toHome(row)
    }
    throw new AppError('changed_elsewhere')
  }

  return {
    async list(owner: string) {
      const rows = await homes.find({ owner }).sort({ address: 1 }).toArray()
      return rows.map((row) => toHome(row))
    },
    async read(owner: string, id: string) {
      return toHome(await find(owner, id))
    },
    async save(owner: string, id: string, update: HomeUpdate) {
      if (update.revision === 0) return create(owner, id, update)
      const { revision, address, placeId, answers } = update
      const row = await homes.findOneAndUpdate(
        { _id: id, owner, revision },
        {
          $set: {
            address,
            answers,
            ...(placeId && { placeId }),
          },
          // A home that moved to a place Google can't find loses the old one.
          ...(!placeId && {
            $unset: { placeId: '' },
          }),
          $inc: { revision: 1 },
        },
        { returnDocument: 'after', ...majority },
      )
      if (row) return toHome(row)
      await find(owner, id)
      throw new AppError('changed_elsewhere')
    },
    async remove(owner: string, id: string) {
      const { deletedCount } = await homes.deleteOne(
        { _id: id, owner },
        majority,
      )
      if (!deletedCount) throw missing()
    },
    saveBill: (owner: string, id: string, bill: BillReading) =>
      changeBills(owner, id, (bills) => {
        const others = bills.filter(
          (saved) => billMonth(saved) !== billMonth(bill),
        )
        if (others.length >= maxBills)
          throw new AppError('invalid_request', {
            message: `A home keeps up to ${maxBills} bills. Delete one to add another.`,
          })
        return [...others, bill].sort((a, b) =>
          a.endsOn.localeCompare(b.endsOn),
        )
      }),
    removeBill: (owner: string, id: string, month: string) =>
      changeBills(owner, id, (bills) => {
        const others = bills.filter((bill) => billMonth(bill) !== month)
        if (others.length === bills.length) throw missing()
        return others
      }),
    async forget(owner: string) {
      await homes.deleteMany({ owner }, majority)
    },
  }
}
export type Homes = Awaited<ReturnType<typeof createHomes>>

export function homesRouter(homes: Homes, requireAccount: RequestHandler) {
  const router = express.Router()
  router.use(homesPath, requireAccount, express.json({ limit: '200kb' }))
  const idOf = (params: unknown) => {
    const result = homeParams.safeParse(params)
    if (!result.success) throw missing()
    return result.data.id
  }
  const billOf = (params: unknown) => {
    const result = homeBillParams.safeParse(params)
    if (!result.success) throw missing()
    return result.data
  }

  router.get(homesPath, async (_req, res) => {
    res.json(homeList.parse(await homes.list(res.locals.owner)))
  })
  router
    .route(homePath)
    .get(async (req, res) => {
      res.json(await homes.read(res.locals.owner, idOf(req.params)))
    })
    .put(async (req, res) => {
      const id = idOf(req.params)
      const input = homeUpdate.safeParse(req.body)
      if (!input.success) throw new AppError('invalid_request')
      res.json(await homes.save(res.locals.owner, id, input.data))
    })
    .delete(async (req, res) => {
      await homes.remove(res.locals.owner, idOf(req.params))
      res.sendStatus(204)
    })
  router
    .route(homeBillPath)
    .put(async (req, res) => {
      const { id, month } = billOf(req.params)
      const bill = billReading.safeParse(req.body)
      if (!bill.success || billMonth(bill.data) !== month)
        throw new AppError('invalid_request')
      res.json(await homes.saveBill(res.locals.owner, id, bill.data))
    })
    .delete(async (req, res) => {
      const { id, month } = billOf(req.params)
      res.json(await homes.removeBill(res.locals.owner, id, month))
    })
  return router
}
