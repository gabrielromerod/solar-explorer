import express from 'express'
import { execFile } from 'node:child_process'
import { ocrPath, scanResult } from '../shared/contracts/bill.ts'
export const scan = express.Router()
scan.post(
  ocrPath,
  express.raw({ type: 'image/jpeg', limit: '2mb' }),
  (req, res) => {
    res.set('Cache-Control', 'no-store')
    if (
      !Buffer.isBuffer(req.body) ||
      req.body[0] !== 255 ||
      req.body[1] !== 216
    ) {
      res.sendStatus(400)
      return
    }
    const child = execFile(
      'tesseract',
      ['stdin', 'stdout', '-l', 'eng'],
      { timeout: 25000, maxBuffer: 120000 },
      (err, text) => {
        const result = scanResult.safeParse({ text })
        if (err || !result.success) res.sendStatus(422)
        else res.json(result.data)
      },
    )
    child.stdin?.on('error', () => {}).end(req.body)
  },
)
