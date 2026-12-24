import {
  audit,
  click,
  expect,
  fits,
  heading,
  pick,
  saved,
  test,
  upload,
} from './steps.mjs'

test('A sample runs the report without spending a guest bill or looking up the example address', async ({
  page,
  bills,
}) => {
  test.slow()
  const calls = []
  page.on('request', (req) => {
    const url = new URL(req.url())
    if (
      /googleapis|gstatic/.test(url.hostname) ||
      /^\/api\/(analysis|address|roof|production|homes|bill)/.test(url.pathname)
    )
      calls.push(url.pathname)
  })
  const banner = page.getByText("You're viewing a sample home.", {
    exact: true,
  })
  await fits(page)
  await click(page, 'Try a sample bill')
  await heading(page, 'A sample roof with 20 panels')
  await expect(banner).toBeVisible()
  await expect(
    page.getByRole('img', { name: /Sample roof/ }).locator('rect'),
  ).toHaveCount(20)
  await audit(page)
  await fits(page)
  await page.reload()
  await click(page, 'Use this sample roof')
  await heading(page, 'What runs from 4 to 9 pm?')
  await expect(banner).toBeVisible()
  await pick(page, 'Do you have an electric car?', 'No')
  await pick(page, 'Do you have a home battery?', 'No')
  await click(page, 'See my summary')
  for (const name of ['Bill', 'Solar', 'Upgrades', 'Today']) {
    await page
      .getByRole('navigation', { name: 'Summary' })
      .getByRole('link', { name })
      .click()
    await expect(banner).toBeVisible()
    await expect(
      page.getByRole('link', { name: 'Save this home' }),
    ).toHaveCount(0)
    await expect(page.locator('h1')).toBeVisible()
  }
  await page.goto('/start/roof')
  await expect(
    page.getByRole('link', { name: 'Check your own roof' }),
  ).toBeVisible()
  expect(calls).toEqual([])
  await page.getByRole('link', { name: 'Check your own roof' }).click()
  await heading(page, 'Where is your home?')
  await expect(banner).toBeVisible()
  await expect(page.getByText(/100 Sample Way/)).toHaveCount(0)
  const field = page.getByRole('combobox', { name: 'Home address' })
  await expect(field).toHaveValue('')
  await field.fill('1200 Main St, Covina, CA')
  await click(page, 'Use this address')
  await heading(page, 'Is this your roof?')
  await click(page, 'This is my roof')
  await heading(page, 'We found about 18 panels. Is that right?')
  await expect(banner).toBeVisible()
  expect(calls).toContain('/api/address')
  expect(calls).toContain('/api/roof')
  await page.getByRole('link', { name: 'Exit sample' }).click()
  await expect(banner).toHaveCount(0)
  await upload(page, bills.nem2)
  await heading(page, 'Is this your address?')
})

test('Signing in never saves a sample home or bill', async ({ page }) => {
  const { default: bill } = await import('../samples/sce-sample-bill.json', {
    with: { type: 'json' },
  })
  const { default: roof } = await import('../samples/riverside-solar.json', {
    with: { type: 'json' },
  })
  await page.route('**/api/sample', (route) =>
    route.fulfill({ json: { bill, roof } }),
  )
  await click(page, 'Try a sample bill')
  await click(page, 'Use this sample roof')
  await pick(page, 'Do you have an electric car?', 'No')
  await pick(page, 'Do you have a home battery?', 'No')
  await click(page, 'See my summary')
  await expect(page.getByRole('navigation', { name: 'Summary' })).toBeVisible()
  await page.getByRole('link', { name: 'Sign in' }).click()
  await heading(page, 'Sign in')
  await page.getByLabel('Email address').fill('visitor@example.com')
  await click(page, 'Email me a sign-in link')
  await click(page, 'Open the test account')
  await heading(page, 'Add your first bill')
  await page.getByRole('link', { name: 'Exit sample' }).click()
  await page.reload()
  await heading(page, 'Add your first bill')
  expect(await saved(page)).toEqual([])
})

test('A limited sample still lets a visitor upload a bill', async ({
  page,
  bills,
}) => {
  await page.route('**/api/sample', (route) =>
    route.fulfill({
      status: 429,
      json: {
        code: 'too_many_requests',
        message: 'Too many sample starts. Try again in a minute.',
        retryable: true,
        retryAfter: 60,
      },
    }),
  )
  await click(page, 'Try a sample bill')
  await expect(page.getByRole('alert')).toContainText('Try again in a minute.')
  await upload(page, bills.noSolar)
  await heading(page, 'Is this your address?')
})
