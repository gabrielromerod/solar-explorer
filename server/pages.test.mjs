import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import express from 'express'
import { noncePlaceholder } from '../shared/csp.ts'

test('Production reuses the HTML template but generates a new nonce on each request', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'solar-pages-'))
  t.after(() => rm(folder, { recursive: true, force: true }))
  const index = join(folder, 'index.html')
  await writeFile(index, `<script nonce="${noncePlaceholder}"></script>`)
  Object.assign(process.env, {
    NODE_ENV: 'production',
    PAGES_FOLDER: folder,
    BETTER_AUTH_URL: 'https://solar.example.com',
    BETTER_AUTH_SECRET: crypto.randomUUID(),
    RESEND_API_KEY: 'mock',
    MAIL_FROM: 'test@example.com',
  })
  const { pages, securityHeaders } = await import('./pages.ts')
  const server = express()
    .use(securityHeaders)
    .use(pages)
    .listen(0, '127.0.0.1')
  t.after(() => server.close())
  await once(server, 'listening')
  async function readNonce() {
    const response = await fetch('http://127.0.0.1:' + server.address().port)
    assert.equal(response.status, 200)
    assert.match(response.headers.get('permissions-policy'), /geolocation=\(\)/)
    assert.equal(response.headers.get('cache-control'), 'no-cache')
    const policy = response.headers.get('content-security-policy')
    const nonce = policy.match(/'nonce-([^']+)'/)[1]
    assert.equal(await response.text(), `<script nonce="${nonce}"></script>`)
    return nonce
  }
  const first = await readNonce()
  await rm(index)
  assert.notEqual(await readNonce(), first)
})
