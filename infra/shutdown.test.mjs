import assert from 'node:assert/strict'
import test from 'node:test'
import { handle } from './shutdown/handler.js'

const env = { TARGET_PROJECT: 'solar-review-only', BUDGET_NAME: 'solar-usage' }
const event = (overrides) => ({
  data: {
    message: {
      data: Buffer.from(
        JSON.stringify({
          budgetDisplayName: env.BUDGET_NAME,
          budgetAmount: 1,
          currencyCode: 'USD',
          costAmount: 1,
          ...overrides,
        }),
      ).toString('base64'),
    },
  },
})
test('ignore other budgets, currencies and costs below one dollar', async () => {
  for (const patch of [
    { costAmount: 0.99 },
    { budgetDisplayName: 'other' },
    { currencyCode: 'EUR' },
    { costAmount: null },
  ]) {
    await handle(event(patch), env, assert.fail)
  }
})
test('at threshold disconnect only the configured project and surface failures', async () => {
  const calls = []
  const request = async (url, options) => {
    calls.push([url, options])
    return Response.json({ access_token: 'simulated' })
  }
  await handle(event({ project: 'other' }), env, request)
  assert.equal(calls.length, 2)
  const [url, options] = calls[1]
  assert.equal(
    url,
    'https://cloudbilling.googleapis.com/v1/projects/solar-review-only/billingInfo',
  )
  assert.equal(options.method, 'PUT')
  assert.deepEqual(JSON.parse(options.body), { billingAccountName: '' })
  await assert.rejects(
    handle(event({}), env, async (url, options) =>
      options.method
        ? new Response(null, { status: 403 })
        : request(url, options),
    ),
    /disconnect failed/,
  )
})
