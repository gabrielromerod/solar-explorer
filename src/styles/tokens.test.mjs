import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'

const root = new URL('../../', import.meta.url)
const read = (path) => readFile(new URL(path, root), 'utf8')

test('DESIGN.md and the tokens have the same colors', async () => {
  const tokens = await read('src/styles/tokens.css')
  const colors = (await read('DESIGN.md'))
    .split('colors:')[1]
    .split('typography:')[0]
  const named = [...colors.matchAll(/^ {2}([\w-]+): '(#\w{6})'$/gm)]
  assert.ok(named.length >= 10)
  for (const [, name, value] of named)
    assert.match(
      tokens,
      new RegExp(`--${name}: (light-dark\\()?${value}`, 'i'),
      name,
    )
})

test('Only the token file has literal colors', async () => {
  const files = await readdir(new URL('src', root), { recursive: true })
  for (const file of files.filter((name) => /\.(css|tsx?)$/.test(name))) {
    if (file.endsWith('tokens.css')) continue
    const found = (await read('src/' + file)).match(
      /#[\da-f]{3,8}\b|\b(rgb|hsl|oklch)a?\(/i,
    )
    assert.equal(found, null, file)
  }
})
