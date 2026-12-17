import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import bill from '../samples/sce-sample-bill.json' with { type: 'json' }
import roof from '../samples/riverside-solar.json' with { type: 'json' }
import { sampleHome, samplePath } from '../shared/contracts/sample.ts'
import { AppError } from './errors.ts'

const example = sampleHome.parse({ bill, roof })

/** A sample start never enters guest tracking or the provider clients. */
export function sampleRouter() {
  return Router().post(
    samplePath,
    rateLimit({
      windowMs: 60_000,
      limit: 5,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: () => {
        throw new AppError('too_many_requests', {
          message: 'Too many sample starts. Try again in a minute.',
          retryAfter: 60,
        })
      },
    }),
    (_req, res) => res.json(example),
  )
}
