import express, { type RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import { resolve } from 'node:path'
import { healthPath, healthResponseSchema } from '../shared/contracts/health.ts'
import { authBase, retiredPaths, routes } from '../shared/routes.ts'
import { accounts, requireAccount } from './account.ts'
import { analyses } from './analysis.ts'
import { AppError, sendError, unknownPath } from './errors.ts'
import { homesRouter } from './homes.ts'
import { services } from './services.ts'
import { appOrigin, production } from './settings.ts'
import { homes } from './store.ts'

/** Refuses changes sent by a page on another site. */
const sameOrigin: RequestHandler = (req, _res, next) => {
  // Better Auth checks the origin of its own requests.
  if (
    req.method !== 'GET' &&
    !req.originalUrl.startsWith(authBase + '/') &&
    req.get('origin') !== appOrigin
  )
    throw new AppError('invalid_request')
  next()
}

const minuteLimit = rateLimit({
  windowMs: 60000,
  limit: 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: () => {
    throw new AppError('too_many_requests', { retryAfter: 60 })
  },
})

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  if (production) {
    app.set('trust proxy', 'loopback')
    app.use((_req, res, next) => {
      res.set({
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'X-Frame-Options': 'DENY',
      })
      next()
    })
    app.use('/api', minuteLimit)
  }
  app.use('/api', sameOrigin, (_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.get(healthPath, (_req, res) => {
    res.json(healthResponseSchema.parse({ status: 'ok' }))
  })
  accounts(app)
  app.use(homesRouter(homes, requireAccount))
  app.use(analyses)
  app.use(services)
  app.use('/api', unknownPath)
  app.use(express.static('dist'))
  app.get(retiredPaths, (_req, res) => res.redirect(routes.bill))
  app.get(Object.values(routes), (_req, res) =>
    res.sendFile(resolve('dist/index.html')),
  )
  app.use(sendError)
  return app
}
