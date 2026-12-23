import express from 'express'
import {
  analysis,
  analysisPath,
  analysisRequest,
} from '../shared/contracts/analysis.ts'
import { billReading } from '../shared/contracts/bill.ts'
import { analyze } from '../shared/insights/analyze.ts'
import { visitorOf } from './account.ts'
import { AppError, parseRequest } from '../shared/contracts/error.ts'
import { guests } from './store.ts'

export const analyses = express.Router()
analyses.post(
  analysisPath,
  express.json({ limit: '1mb' }),
  async (req, res) => {
    const issuer: unknown = req.body?.bill?.issuer
    if (
      typeof issuer === 'string' &&
      issuer.trim() &&
      issuer !== billReading.shape.issuer.value
    )
      throw new AppError('not_sce_bill')
    const input = parseRequest(analysisRequest, req.body)
    const visitor = await visitorOf(req, res)
    if (visitor.kind === 'guest') await guests.claim(visitor, input.bill)
    res.json(analysis.parse({ insights: analyze(input) }))
  },
)
