import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import express from 'express'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { identifyBill } from '../shared/bill/identify.ts'
import { parseBill } from '../shared/bill/parseBill.ts'
import { samplePath, sampleHome } from '../shared/contracts/sample.ts'
import { sendError } from './errors.ts'
import { sampleRouter } from './sample.ts'

test('The stamped PDF and sample API give the same SCE reading', async (t) => {
  const app = express()
  app.use(sampleRouter())
  app.use(sendError)
  const server = app.listen(0, '127.0.0.1')
  t.after(() => server.close())
  await once(server, 'listening')
  const start = () =>
    fetch('http://127.0.0.1:' + server.address().port + samplePath, {
      method: 'POST',
    })
  const first = await start()
  assert.equal(first.status, 200)
  assert.equal(first.headers.get('set-cookie'), null)
  const home = sampleHome.parse(await first.json())
  assert.equal(sampleHome.safeParse({ ...home, roof: {} }).success, false)
  const data = await readFile(
    new URL('../samples/sce-sample-bill.pdf', import.meta.url),
  )
  const task = getDocument({ data: new Uint8Array(data), verbosity: 0 })
  try {
    const pdf = await task.promise
    assert.equal(pdf.numPages, 8)
    const pages = []
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i)
      const lines = (await page.getTextContent()).items
        .map((item) => item.str ?? '')
        .join(' ')
      assert.ok(lines.includes('SAMPLE — NOT A REAL BILL'))
      assert.ok(lines.includes('Sample Customer'))
      assert.equal((await page.getAnnotations()).length, 0)
      pages.push(lines)
    }
    const text = pages.join(' ')
    assert.equal(identifyBill(text), 'sce')
    assert.deepEqual(JSON.parse(JSON.stringify(parseBill(text))), home.bill)
    assert.equal(home.bill.address, '100 Sample Way, Riverside, CA 92501')
    assert.equal(home.bill.periods.length, 6)
  } finally {
    await task.destroy()
  }
  for (let i = 1; i < 5; i++) assert.equal((await start()).status, 200)
  const blocked = await start()
  assert.equal(blocked.status, 429)
  assert.equal((await blocked.json()).code, 'too_many_requests')
})
