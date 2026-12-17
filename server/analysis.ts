import express from 'express'
import {
  analysis,
  analysisPath,
  analysisRequest,
} from '../shared/contracts/analysis.ts'
import { billInsights } from '../shared/insights/report.ts'
import { visitorOf } from './account.ts'
import { AppError } from './errors.ts'
import { guests } from './store.ts'

export const analyses = express.Router()
analyses.post(
  analysisPath,
  express.json({ limit: '1mb' }),
  async (req, res) => {
    const input = analysisRequest.safeParse(req.body)
    if (!input.success)
      throw new AppError(
        input.error.issues.some(({ path }) => path.join('.') === 'bill.issuer')
          ? 'not_sce_bill'
          : 'invalid_request',
      )
    const visitor = await visitorOf(req, res)
    if (visitor.kind === 'guest') await guests.claim(visitor, input.data.bill)
    res.json(analysis.parse({ insights: billInsights(input.data.bill) }))
  },
)
