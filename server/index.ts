import { retiredPaths, routes } from '../shared/routes.ts'
import { extraction } from './extraction.ts'
import { accounts, requireAccount, closeDatabase } from './account.ts'
import { scan } from './scan.ts'
import { solarRouter } from './solar.ts'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import { resolve } from 'node:path'
import { healthPath, healthResponseSchema } from '../shared/contracts/health.ts'
import { extractPath, ocrPath } from '../shared/contracts/bill.ts'
import { countPath } from '../shared/contracts/solar.ts'

const app = express()
const port = Number(process.env.PORT || 3000)
app.disable('x-powered-by')
if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 'loopback')
  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
    })
    next()
  })
  app.use(
    '/api',
    rateLimit({
      windowMs: 60000,
      limit: 120,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
    }),
  )
  app.post(
    [extractPath, countPath],
    requireAccount,
    rateLimit({
      windowMs: 3600000,
      limit: 20,
      keyGenerator: (_req, res) => res.locals.identity.owner,
    }),
  )
  app.post(ocrPath, rateLimit({ windowMs: 60000, limit: 30 }))
}
accounts(app)
app.use(scan)
app.use(extraction)
app.use('/api/solar', express.json({ limit: '4kb' }))
app.use(solarRouter)
app.get(healthPath, (_req, res) => {
  res.json(healthResponseSchema.parse({ status: 'ok' }))
})
app.use(express.static('dist'))
app.get(retiredPaths, (_req, res) => res.redirect(routes.bill))
app.get(Object.values(routes), (_req, res) =>
  res.sendFile(resolve('dist/index.html')),
)
const server = app.listen(port, '127.0.0.1', () => {
  console.log(`Solar Explorer listening at http://127.0.0.1:${port}`)
})

function shutdown() {
  server.close(() => {
    void closeDatabase()
  })
}
process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)
