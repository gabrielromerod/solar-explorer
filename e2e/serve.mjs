import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const dir = mkdtempSync(join(tmpdir(), 'solar-e2e-'))
process.env.SOLAR_DATA_DIR = dir
process.on('exit', () => rmSync(dir, { force: true, recursive: true }))
process.once('SIGTERM', () => process.exit())
await import('../server/index.ts')
