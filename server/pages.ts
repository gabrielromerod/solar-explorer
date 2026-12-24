import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import express, { type RequestHandler } from 'express'
import { noncePlaceholder } from '../shared/csp.ts'
import { retiredPaths, routes } from '../shared/routes.ts'
import { pagesFolder, production } from './settings.ts'

export const securityHeaders: RequestHandler = (_req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy':
      'camera=(), microphone=(), geolocation=(), payment=()',
    // Google checks the site's address before it accepts the map's key.
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  })
  next()
}

/**
 * Allows this site and Google Maps, and nothing else. It is the strict policy
 * from developers.google.com/maps/documentation/javascript/content-security-policy
 * plus this site's own styles, fonts and PDF worker.
 */
const pagePolicy = (nonce: string) =>
  [
    "default-src 'self'",
    `script-src 'nonce-${nonce}' 'strict-dynamic' https: 'unsafe-eval' blob:`,
    `style-src 'self' 'nonce-${nonce}' https://fonts.googleapis.com`,
    "img-src 'self' data: https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.googleusercontent.com",
    "font-src 'self' https://fonts.gstatic.com",
    "connect-src 'self' data: blob: https://*.googleapis.com https://*.google.com https://*.gstatic.com",
    'frame-src https://*.google.com',
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ')

// A production process serves one build. Only cache the unmodified template.
let template: string | undefined

export const pages = express.Router()
// Only the assets are plain files, because the page itself needs a nonce.
pages.use(
  '/assets',
  express.static(pagesFolder + '/assets', { redirect: false }),
)
pages.get(retiredPaths, (_req, res) => res.redirect(routes.bill))
pages.get(Object.values(routes), async (_req, res) => {
  const nonce = randomBytes(16).toString('base64')
  const html = template ?? (await readFile(pagesFolder + '/index.html', 'utf8'))
  if (production) template = html
  res
    .set({
      'Content-Security-Policy': pagePolicy(nonce),
      'Cache-Control': 'no-cache',
    })
    .type('html')
    .send(html.replaceAll(noncePlaceholder, nonce))
})
