import { test, expect, chromium } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const address = '100 Main St, Los Angeles, CA 90012'
const button = (page, name) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
const click = (page, name) => button(page, name).click({ timeout: 5000 })
const errors = new WeakMap()
test.beforeEach(async ({ page }) => {
  const failures = []
  errors.set(page, failures)
  page.on('pageerror', (error) => failures.push(error.message))
  await page.route('**/api/solar/suggest', (r) =>
    r.fulfill({ json: { addresses: [address] } }),
  )
  await page.route('**/api/solar/roof', (r) =>
    r.fulfill({
      json: {
        address,
        zip: '90012',
        center: { latitude: 34.05, longitude: -118.24 },
      },
    }),
  )
  await page.route('https://server.arcgisonline.com/**', (r) =>
    r.request().url().includes('/tilemap/')
      ? r.fulfill({ json: { data: Array(25).fill(1) } })
      : r.fulfill({
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="gray"/></svg>',
          contentType: 'image/svg+xml',
          headers: { 'Access-Control-Allow-Origin': '*' },
        }),
  )
  await page.goto('/')
})
test.afterEach(async ({ page }) => expect(errors.get(page)).toEqual([]))
async function audit(page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect
    .soft(violations.map((v) => [v.id, v.nodes.map((n) => n.target)]))
    .toEqual([])
  expect
    .soft(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    .toBe(true)
}
async function signin(page) {
  await click(page, 'Sign in')
  await click(page, 'Use local account')
  await expect(page.getByRole('heading', { name: 'My profile' })).toBeVisible()
}
async function pin(page) {
  await click(page, /Continue/)
  await expect(button(page, /Confirm home/)).toBeDisabled()
  await click(page, 'Mark center')
  await click(page, /Confirm home/)
}
async function manual(page) {
  await click(page, 'Lower my bill')
  await click(page, 'Start without a bill')
  await page.getByLabel('Bill amount').fill('100')
  await click(page, /Continue/)
  const field = page.getByRole('combobox')
  const height = await page.evaluate(
    () => document.documentElement.scrollHeight,
  )
  await field.fill('100 Main')
  await expect(page.getByRole('option')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(
    height,
  )
  await field.press('ArrowDown')
  await field.press('Enter')
  await pin(page)
  await page.getByLabel('Billing month').fill('2026-11')
  await page.getByLabel(/Electricity bought/).fill('370')
  await click(page, /Continue/)
  await click(page, /Dishwasher/)
  await click(page, 'Continue')
  await click(page, /Evening/)
  await expect(page.getByText('$100.00', { exact: true })).toBeVisible()
}
test('Profile, report, home pin, refresh, sign out and remove saved data', async ({
  page,
}) => {
  await audit(page)
  await manual(page)
  await audit(page)
  await signin(page)
  await click(page, 'Edit name')
  await page.getByLabel('Display name').fill('Alex')
  await click(page, 'Save name')
  await expect(page.getByText('Name saved.')).toBeVisible()
  await click(page, /Save report and home/)
  await expect(page.getByText('Report saved.')).toBeVisible()
  await audit(page)
  await page.reload()
  await click(page, /Open saved report/)
  await expect(page.getByText(/Your dishwasher/)).toBeVisible()
  await click(page, /Explore other goals/)
  await click(page, /Check my roof/)
  await expect(
    page.getByRole('heading', { name: 'Count your solar panels' }),
  ).toBeVisible()
  await click(page, 'My profile')
  await click(page, 'Sign out')
  await expect(button(page, 'Sign in')).toBeVisible()
  await signin(page)
  await expect(page.getByText('Alex')).toBeVisible()
  await click(page, 'Remove saved data')
  await click(page, 'Remove saved data')
  await expect(page.getByText('No saved bills')).toBeVisible()
  await click(page, 'Close')
  await expect(button(page, /Open saved report/)).toHaveCount(0)
})
for (const width of [390, 1280])
  test(
    'EV five options, keyboard, search and save ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
      await click(page, /Plan electric car/)
      await audit(page)
      const trigger = button(page, /Make Ford/)
      await trigger.focus()
      await trigger.press('Enter')
      const popup = page.locator('.pickerPopup:popover-open')
      await expect(popup.locator('[aria-pressed]')).toHaveCount(5)
      await click(page, 'Next make options')
      await expect(popup.locator('[aria-pressed]')).toHaveCount(5)
      await page.getByRole('searchbox').fill('tes')
      await click(page, 'Tesla')
      await expect(button(page, /Make Tesla/)).toBeFocused()
      await click(page, /^Model /)
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('Enter')
      await click(page, /Charges per week 2/)
      await expect(popup.locator('[aria-pressed=true]')).toBeFocused()
      await page.keyboard.press('ArrowRight')
      await expect(popup.locator('[aria-pressed]')).toHaveCount(2)
      await page.keyboard.press('Escape')
      await expect(popup).toHaveCount(0)
      await signin(page)
      await click(page, 'Save charging plan')
      await expect(page.getByText('Charging plan saved.')).toBeVisible()
      await page.reload()
      await click(page, 'My profile')
      await click(page, 'Open plan')
      await expect(button(page, /Make Tesla/)).toBeVisible()
      await page.getByRole('radio').first().check()
      await click(page, /Charges per week 2/)
      await click(page, 'Next charges per week options')
      await click(page, '7')
      await expect(
        page.getByRole('heading', { name: 'Estimate paused' }),
      ).toBeVisible()
      await click(page, /Reset/)
      await expect(
        page.getByRole('heading', { name: 'Estimated charging cost' }),
      ).toBeVisible()
    },
  )
test('Solar direct, capture, mark, outage recovery and monthly estimate', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await click(page, /Check my roof/)
  await page.getByRole('combobox').fill(address)
  await pin(page)
  await click(page, 'Capture roof photo')
  await click(page, 'Mark center')
  await expect(page.getByLabel('Panel count')).toHaveValue('1')
  await page.getByLabel('Panel count').fill('12')
  await click(page, 'Check tilt and direction')
  let calls = 0
  await page.route('**/api/solar/estimate', (r) => {
    const body = r.request().postDataJSON()
    expect(body.capacity).toBe(4.8)
    expect(body.position).toBeTruthy()
    return ++calls === 1
      ? r.fulfill({ status: 503, json: { code: 'unavailable' } })
      : r.fulfill({
          json: {
            annualProduction: 6000,
            monthlyProduction: Array(12).fill(500),
          },
        })
  })
  await click(page, 'Calculate production')
  await click(page, 'Retry')
  await expect(page.getByText('6,000 kWh', { exact: true })).toBeVisible()
  await audit(page)
  await signin(page)
  await click(page, 'Close')
  await click(page, 'Save solar estimate')
  await click(page, 'Save estimate')
  await expect(page.getByText('Solar estimate saved.')).toBeVisible()
  await click(page, 'Sign out')
  await page.reload()
  await signin(page)
  await click(page, 'Open estimate')
  await expect(page.getByText('6,000 kWh', { exact: true })).toBeVisible()
  await expect(page.getByText(/12 panels × 400 W/)).toBeVisible()
  expect(calls).toBe(2)
  await click(page, 'Show monthly estimates')
  await expect(page.getByRole('table')).toBeVisible()
})
test('Outage devices can be added and removed', async ({ page }) => {
  await click(page, /Keep essentials/)
  await page.getByLabel('Device').fill('Fridge')
  await page.getByLabel(/Running power/).fill('100')
  await page.getByLabel('Hours per day').fill('10')
  await click(page, 'Add device')
  await expect(page.getByText('1 kWh', { exact: true })).toBeVisible()
  await audit(page)
  await click(page, 'Remove Fridge')
  await expect(page.getByText(/Add a device/)).toBeVisible()
})
test('Files, size limit, 5 rows, preview and removal', async ({ page }) => {
  await click(page, 'Lower my bill')
  const input = page.locator('input[type=file]').first()
  await input.setInputFiles({
    name: 'long.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.alloc(1000000),
  })
  await expect(page.getByText('Upload a PDF under 1 MB.')).toBeVisible()
  const buffer = await page.screenshot()
  await input.setInputFiles(
    Array.from({ length: 6 }, (_, i) => ({
      name: 'bill' + i + '.png',
      mimeType: 'image/png',
      buffer,
    })),
  )
  await expect(page.locator('.billRow')).toHaveCount(5)
  await click(page, 'Next')
  await click(page, 'Preview bill5.png')
  await click(page, 'Close preview')
  await click(page, 'Remove bill5.png')
  await expect(page.locator('.billRow')).toHaveCount(5)
  await expect(button(page, 'Next')).toHaveCount(0)
})
test('PDF real text extraction skips known usage', async ({
  page,
  context,
  browserName,
}) => {
  const generator = browserName === 'chromium' ? null : await chromium.launch()
  const source = await (generator ?? context).newPage()
  await source.setContent(
    '<p>Service address: ' +
      address +
      '</p><p>Billing period: 11/01/2026 to 11/30/2026</p><p>Rate plan: TOU-D-4-9PM</p><p>Grid purchases: 123 kWh</p><p>Total due: $57.30</p>',
  )
  const buffer = await source.pdf()
  await source.close()
  await generator?.close()
  await click(page, 'Lower my bill')
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name: 'bill.pdf', mimeType: 'application/pdf', buffer })
  await click(page, 'Analyze bill')
  await expect(page.getByRole('combobox')).toHaveValue(address)
  await pin(page)
  await click(page, 'View my bill summary')
  await expect(page.getByText('$57.30', { exact: true })).toBeVisible()
  await expect(page.getByText('123 kWh', { exact: true })).toBeVisible()
})
test('Local identity isolation, authentication, stale updates and malformed input', async ({
  page,
  browser,
}) => {
  const resource = '/api/account/profile'
  const headers = { Origin: new URL(page.url()).origin }
  const write = (data) => page.request.put(resource, { headers, data })
  expect((await write({})).status()).toBe(401)
  await signin(page)
  const profile = await (await page.request.get(resource)).json()
  const request = {
    owner: profile.owner,
    revision: 0,
    data: { name: 'Local user' },
  }
  expect((await write({ ...request, data: { name: 2 } })).status()).toBe(400)
  expect((await write(request)).status()).toBe(200)
  expect((await write(request)).status()).toBe(409)
  const other = await browser.newPage()
  await other.goto(page.url())
  await signin(other)
  const second = await (await other.request.get(resource)).json()
  expect(second.owner).not.toBe(profile.owner)
  expect(second.data.name).toBe('')
  expect(
    (
      await other.request.put(resource, {
        headers,
        data: { ...request, revision: 1 },
      })
    ).status(),
  ).toBe(409)
  await other.close()
})
test('Profile home creation, map unavailable and saved address reuse', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await signin(page)
  await click(page, 'Add home')
  await page.getByRole('combobox').fill('Bad value')
  await click(page, /Continue/)
  await expect(page.getByRole('alert')).toContainText('street number')
  await page.route('**/api/solar/roof', (r) =>
    r.fulfill({ status: 503, json: { code: 'unavailable' } }),
  )
  await page.getByRole('combobox').fill(address)
  await click(page, /Continue/)
  await click(page, 'Continue without map')
  await expect(page.getByText('Home saved.')).toBeVisible()
  await click(page, 'Close')
  await click(page, 'Just review my bill')
  await click(page, 'Start without a bill')
  await expect(page.getByText(address)).toBeVisible()
  await page.getByLabel('Bill amount').fill('35')
  await click(page, /Continue/)
  await page.getByLabel('Billing month').fill('2026-10')
  await page.getByLabel(/Electricity bought/).fill('140')
  await click(page, /Continue/)
  await expect(
    page.getByRole('heading', { name: 'Your energy report' }),
  ).toBeVisible()
  await click(page, 'Save report')
  await click(page.getByRole('dialog'), 'Save report')
  await expect(page.getByText('Report saved.')).toBeVisible()
  await expect(button(page, /Replace saved report/)).toHaveCount(0)
})
test('Multiple PDFs require login, compare two months and remove one', async ({
  page,
  context,
  browserName,
}) => {
  const generator = browserName === 'chromium' ? null : await chromium.launch()
  const source = await (generator ?? context).newPage()
  const files = []
  for (const month of [10, 11]) {
    await source.setContent(
      '<p>Service address: ' +
        address +
        '</p><p>Billing period: ' +
        month +
        '/01/2026 to ' +
        month +
        '/30/2026</p><p>Rate plan: TOU-D-4-9PM</p><p>Grid purchases: 123 kWh</p><p>Total due: $57.30</p>',
    )
    files.push({
      name: month + '.pdf',
      mimeType: 'application/pdf',
      buffer: await source.pdf(),
    })
  }
  await source.close()
  await generator?.close()
  await click(page, 'Just review my bill')
  await page.locator('input[type=file]').first().setInputFiles(files)
  await click(page, 'Sign in to continue')
  await click(page, 'Use local account')
  await pin(page)
  await page.getByText('Compare 2 bills').click()
  await click(page, 'Remove 2026-10')
  await expect(page.getByText('Compare 2 bills')).toHaveCount(0)
})
test('Real photo text reading with local OCR', async ({
  page,
  context,
  browserName,
}) => {
  const generator = browserName === 'chromium' ? null : await chromium.launch()
  const source = await (generator ?? context).newPage()
  await source.setContent(
    '<body style="font:32px Arial;padding:32px"><p>Billing period: 10/01/2026 to 10/31/2026</p><p>Grid purchases: 283 kWh</p><p>Total due: $72.40</p><p>Rate plan: TOU-D-4-9PM</p></body>',
  )
  const buffer = await source.screenshot()
  await source.close()
  await generator?.close()
  await click(page, 'Just review my bill')
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name: 'bill.png', mimeType: 'image/png', buffer })
  await click(page, 'Analyze bill')
  await page.getByRole('combobox').fill(address)
  await pin(page)
  await expect(page.getByText('283 kWh', { exact: true })).toBeVisible()
  await expect(page.getByText('$72.40', { exact: true })).toBeVisible()
})
test('Roof photograph marks follow the image and support undo', async ({
  page,
}) => {
  const buffer = await page.screenshot()
  await click(page, /Check my roof/)
  await page.getByRole('combobox').fill(address)
  await pin(page)
  await page.getByText('Use my own photo').click()
  await page
    .getByLabel('Roof photo', { exact: true })
    .setInputFiles({ name: 'roof.png', mimeType: 'image/png', buffer })
  const photo = button(page, 'Mark a panel on your roof photo')
  await photo.click({ position: { x: 50, y: 100 } })
  await photo.click({ position: { x: 120, y: 100 } })
  await expect(page.getByLabel('Panel count')).toHaveValue('2')
  await click(page, 'Undo')
  await expect(page.getByLabel('Panel count')).toHaveValue('1')
  await click(page, 'Remove photo')
  await expect(page.getByLabel('Panel count')).toHaveValue('')
})
test('Edit bill, reject duplicate month and save changes', async ({ page }) => {
  await manual(page)
  await page.getByText('Bill details and rates').click()
  await click(page, 'Edit details')
  await click(page, /^Bill .*Edit$/)
  await page.getByLabel('Amount due').fill('144')
  await click(page, /Continue/)
  await click(page, /Save changes/)
  await expect(page.getByText('$144.00', { exact: true })).toBeVisible()
  await click(page, /Add another bill/)
  await click(page, 'Use local account')
  await click(page, 'Start without a bill')
  await page.getByLabel('Bill amount').fill('123')
  await click(page, /Continue/)
  await page.getByLabel('Billing month').fill('2026-11')
  await page.getByLabel(/Electricity bought/).fill('200')
  await click(page, /Continue/)
  await expect(page.getByRole('alert')).toContainText('already listed')
  await page.getByLabel('Billing month').fill('2026-12')
  await click(page, /Continue/)
  await expect(page.getByText('Compare 2 bills')).toBeVisible()
})
test('Direct EV entry, custom prices, saved estimate, return to goals', async ({
  page,
}) => {
  await page.goto('/?view=ev')
  await page.getByText('Electricity rates', { exact: true }).click()
  await page.getByLabel('4–9 pm (¢/kWh)').fill('20')
  await page.getByLabel('Other hours (¢/kWh)').fill('20')
  await click(page, 'Apply rates')
  await expect(page.locator('.evTotal strong')).toHaveText('$83.20')
  await signin(page)
  await click(page, 'Save charging plan')
  await expect(page.getByText('Charging plan saved.')).toBeVisible()
  await page.goto('/')
  await click(page, 'My profile')
  await click(page, 'Open plan')
  await expect(page.locator('.evTotal strong')).toHaveText('$83.20')
  await click(page, 'Back to goals')
  await expect(button(page, /Lower my bill/)).toBeVisible()
})
test('Narrow solar progress and compact desktop upload have no layout shift', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await click(page, /Check my roof/)
  await page.getByRole('combobox').waitFor()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  )
  await page.setViewportSize({ width: 909, height: 620 })
  await click(page, 'Solar Explorer')
  await click(page, /Lower my bill/)
  const panel = page.locator('main > section')
  const before = await panel.boundingBox()
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(
    620,
  )
  const buffer = await page.screenshot()
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'A very long bill filename that should never expand the page width.png',
    mimeType: 'image/png',
    buffer,
  })
  await expect(page.locator('.billRow')).toHaveCount(1)
  expect(await panel.boundingBox()).toEqual(before)
})

test('Browser history, direct links and missing workflow prerequisites', async ({
  page,
}) => {
  await click(page, 'Lower my bill')
  await expect(page).toHaveURL(/\/bill$/)
  await click(page, 'Start without a bill')
  await expect(page).toHaveURL(/\/bill\/manual$/)
  await page.goBack()
  await expect(button(page, 'Start without a bill')).toBeVisible()
  await page.goForward()
  await expect(page.getByLabel('Bill amount')).toBeVisible()
  await page.goto('/ev')
  await page.reload()
  await expect(
    page.getByRole('heading', { name: /EV charging at home/i }).first(),
  ).toBeVisible()
  await page.goto('/solar/roof')
  await expect(page).toHaveURL(/\/solar$/)
  await page.goto('/bill/reading')
  await expect(page).toHaveURL(/\/bill$/)
  await page.goto('/report')
  await expect(button(page, 'Lower my bill')).toBeVisible()
  const missing = await page.request.get('/api/nonexistent')
  expect(missing.status()).toBe(404)
})

test('Signing out clears saved report access across tabs and history', async ({
  page,
  context,
}) => {
  await manual(page)
  await signin(page)
  await click(page, /Save report and home/)
  await expect(page.getByText('Report saved.')).toBeVisible()
  const other = await context.newPage()
  await other.goto('/')
  await click(other, /Open saved report/)
  await expect(other).toHaveURL(/\/report$/)
  await click(page, 'Sign out')
  await expect(button(other, 'Sign in')).toBeVisible()
  await other.goBack()
  await expect(button(other, 'Sign in')).toBeVisible()
  await expect(button(other, /Open saved report/)).toHaveCount(0)
  expect(
    await (await other.request.get('/api/account/profile')).json(),
  ).toBeNull()
})

test('Monthly charging persists across sign-out and restores cost', async ({
  page,
}) => {
  await click(page, /Plan electric car/)
  await page.getByLabel('Count charges by').selectOption({ label: 'Month' })
  await click(page, 'Charges per month 2')
  await click(page, '1')
  await expect(page.locator('.evTotal strong')).toHaveText('$16.70')
  await click(page, 'Save EV plan')
  await click(page, 'Use local account')
  await click(page, 'Save charging plan')
  await expect(page.getByText('Charging plan saved.')).toBeVisible()
  await click(page, 'Sign out')
  await signin(page)
  await click(page, 'Open plan')
  await expect(button(page, 'Charges per month 1')).toBeVisible()
  await expect(page.locator('.evTotal strong')).toHaveText('$16.70')
})
