import { parseBill } from '../shared/bill/parseBill.ts'
import { textOf } from '../shared/bill/samples.mjs'
import { address } from './bills.mjs'
import { standInForGoogle } from './google.mjs'
import {
  audit,
  click,
  expect,
  finishWithoutSolar,
  finishWithSolar,
  fits,
  heading,
  openTestAccount,
  pick,
  test,
  upload,
} from './steps.mjs'

const view = (page, name) =>
  page
    .getByRole('navigation', { name: 'Summary' })
    .getByRole('link', { name })
    .click()
const closeDialog = (page) =>
  page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()

test('Upgrades compare every way to pay, with the person’s own quotes', async ({
  page,
  bills,
}) => {
  await finishWithSolar(page, bills.solarBilling)
  await view(page, 'Upgrades')
  await heading(page, /^A battery: \$.* ahead$/)
  await expect(page.getByText(/at a typical \$14,125/)).toBeVisible()
  const row = (name) => page.getByRole('row', { name })
  for (const way of ['Cash', 'Loan', 'Lease saves'])
    await expect(row(way).getByRole('cell')).toHaveCount(3)
  await expect(row('Lease')).toContainText(/under \$\d+ a month/)
  await page.getByLabel('Battery price').fill('10000')
  await expect(page.getByText(/at your \$10,000/)).toBeVisible()
  await page.getByLabel('Lease payment').fill('60')
  await expect(row('Lease')).toContainText('k')
  await pick(page, 'Upgrade to compare', 'Panels')
  await heading(page, /^Adding 3 more panels: \$.* behind$/)
  // A lease quote belongs to the upgrade it was for.
  await expect(page.getByLabel('Lease payment')).toHaveValue('')
  await click(page, 'How we got this: this comparison')
  await expect(page.getByRole('dialog')).toContainText('Sources:')
  await audit(page)
  await closeDialog(page)
  await fits(page)
  // Quotes stay in this browser.
  await page.reload()
  await expect(page.getByLabel('Battery price')).toHaveValue('10000')
})

test('Upgrades say why there is nothing to compare', async ({
  page,
  bills,
}) => {
  await finishWithoutSolar(page, bills.tiered)
  await view(page, 'Upgrades')
  await heading(page, 'We can’t compare yet')
  await expect(page.getByText(/same price all day/)).toBeVisible()
  await audit(page)
  await fits(page)
})

test('The day opens now and follows touch, mouse and keyboard', async ({
  page,
  bills,
}) => {
  // 5 pm on a summer weekday in California, whatever this computer's time is.
  await page.clock.setFixedTime('2026-07-08T00:00:00Z')
  await finishWithSolar(page, bills.solarBilling)
  const time = page.getByRole('slider', { name: 'Time of day' })
  const says = (text) => expect(time).toHaveAttribute('aria-valuetext', text)
  await says(/^5:00 pm\. A kWh costs 60¢, the top price\. Your panels make/)
  await expect(page.getByText(/Tuesday, July 7\. Sun from 5:4/)).toBeVisible()
  await expect(
    page.getByText(/Modeled\. Your bill gives totals, not hours\./),
  ).toBeVisible()

  await time.focus()
  await page.keyboard.press('ArrowLeft')
  await says(/^4:45 pm/)
  await page.keyboard.press('Home')
  await says(/^12:00 am.*make nothing at this hour/)
  const { x, y, width, height } = await time.boundingBox()
  await page.mouse.click(x + width / 2, y + height / 2)
  await says(/^1[12]:\d\d [ap]m\. A kWh costs 34¢, the lowest price/)

  const day = page.getByRole('group', { name: 'Day to show' })
  await time.fill(String(17 * 60))
  await page.getByLabel('Date').fill('2026-07-11')
  await says(/A kWh costs 46¢/)
  await day.getByRole('button', { name: 'Winter' }).click()
  await expect(page.getByText(/Monday, December 21\. Sun/)).toBeVisible()
  await says(/A kWh costs 52¢/)
  await day.getByRole('button', { name: 'Now' }).click()
  await says(/^5:00 pm\. A kWh costs 60¢/)
  await fits(page)
  await audit(page)
  await click(page, 'How we got this: a day at your home')
  await expect(page.getByRole('dialog').getByRole('row')).toHaveCount(25)
  await audit(page)
})

test('Dragging the day works with a finger', async ({ browser, bills }) => {
  const context = await browser.newContext({
    ...(browser.browserType().name() !== 'firefox' && { isMobile: true }),
    hasTouch: true,
    viewport: { width: 375, height: 667 },
    reducedMotion: 'reduce',
    baseURL: 'http://localhost:4174',
  })
  const page = await context.newPage()
  await standInForGoogle(page)
  await page.goto('/')
  await finishWithoutSolar(page, bills.noSolar)
  const time = page.getByRole('slider', { name: 'Time of day' })
  const { x, y, width, height } = await time.boundingBox()
  await page.touchscreen.tap(x + width / 4, y + height / 2)
  await expect(time).toHaveAttribute('aria-valuetext', /^[56]:\d\d am/)
  await context.close()
})

test('Each tab explains itself and where its numbers come from', async ({
  page,
  bills,
}) => {
  test.slow()
  await finishWithSolar(page, bills.nem2)
  for (const name of ['Today', 'Bill', 'Solar']) {
    await view(page, name)
    await fits(page)
    const proofs = page.getByRole('button', { name: /^How we got this/ })
    expect(await proofs.count()).toBeGreaterThan(0)
    await proofs.first().click()
    await expect(page.getByRole('dialog')).toContainText('Source')
    await closeDialog(page)
  }
  await heading(page, /Your home used 6\d\d kWh of solar that SCE never saw/)
  await expect(page.getByText(/Each kWh you send at noon earns/)).toBeVisible()
  await view(page, 'Bill')
  await expect(
    page.getByRole('img', { name: /^Estimated monthly cost. 2026/ }),
  ).toBeVisible()
})

test('Without an estimate, the report says why and can try again', async ({
  page,
  bills,
}) => {
  let works = false
  await page.route('**/api/production', (route) =>
    works
      ? route.fallback()
      : route.fulfill({
          status: 503,
          json: {
            code: 'service_unavailable',
            message: 'The solar estimate isn’t available right now.',
            retryable: true,
          },
        }),
  )
  await finishWithSolar(page, bills.nem2)
  await expect(page.getByRole('alert')).toContainText('isn’t available')
  await view(page, 'Solar')
  await expect(page.getByRole('alert')).toContainText('isn’t available')
  await audit(page)
  works = true
  await click(page, 'Try again')
  await heading(page, /Your home used/)
})

test('Every kind of bill gets a complete report', async ({ page, bills }) => {
  test.slow()
  for (const name of ['tiered', 'care', 'community']) {
    await page.context().clearCookies()
    await page.goto('/')
    await page.evaluate(() => localStorage.clear())
    await page.goto('/')
    await finishWithoutSolar(page, bills[name])
    for (const tab of ['Today', 'Bill', 'Upgrades']) {
      await view(page, tab)
      await fits(page)
      await audit(page)
    }
  }
})

test('A saved home shows its history, with gaps for what is missing', async ({
  page,
  bills,
}) => {
  test.slow()
  await finishWithoutSolar(page, bills.noSolar)
  await page.getByRole('link', { name: 'Save this home' }).click()
  await openTestAccount(page)
  await expect(page.getByText('Saved to your account.')).toBeVisible()
  await page.getByRole('link', { name: address }).click()
  await heading(page, address)
  await expect(page.getByText(/Add next month’s bill/)).toBeVisible()
  await click(page, 'Your prices')
  await expect(page.getByText(/Two bills show whether/)).toBeVisible()
  await fits(page)
  await audit(page)

  // August is missing, and September doesn't print its cost.
  const id = page.url().split('/').at(-1)
  const july = parseBill(textOf('noSolar'))
  for (const [month, changes] of [
    ['09', { monthCost: undefined, imports: 700 }],
    [
      '10',
      {
        imports: 600,
        periods: july.periods.map((row) => ({
          ...row,
          imports: row.imports * 0.75,
        })),
      },
    ],
  ]) {
    const saved = await page.request.put(
      `/api/homes/${id}/bills/2026-${month}`,
      {
        headers: { origin: new URL(page.url()).origin },
        data: {
          ...july,
          startsOn: `2026-${month}-01`,
          endsOn: `2026-${month}-28`,
          ...changes,
        },
      },
    )
    expect(saved.status()).toBe(200)
  }
  await page.reload()
  const chart = (name) => page.getByRole('img', { name })
  await expect(chart(/^Bought from SCE/)).toHaveAccessibleName(
    /July 2026: 812 kWh, August 2026: No bill, September 2026: 700 kWh/,
  )
  await expect(chart(/^Electricity cost/)).toHaveAccessibleName(
    /August 2026: No bill, September 2026: Not on bill, October 2026: \$/,
  )
  // July stands alone, and a line joins only the two months in a row.
  await expect(chart(/^Bought/).locator('.line')).toHaveCount(2)
  await expect(chart(/^Electricity cost/).locator('circle')).toHaveCount(2)
  await expect(page.getByText('Gray months have no bill.')).toBeVisible()
  await fits(page)
  await audit(page)
  await click(page, 'How we got this: your bill history')
  await expect(page.getByRole('dialog').getByRole('row')).toHaveCount(5)
  await closeDialog(page)
  await click(page, 'Your prices')
  await expect(chart(/^Printed price/)).toHaveAccessibleName(/Summer peak: /)
  await fits(page)
  await audit(page)

  // The newest bill is compared with the one before it.
  await click(page, 'See this home’s summary')
  await view(page, 'Bill')
  await expect(page.getByText(/less than in September 2026/)).toBeVisible()
  await expect(page.getByText('How much you used')).toBeVisible()
  await fits(page)
})

test('A page that fails to load can be loaded again', async ({
  page,
  bills,
}) => {
  await page.route('**/assets/Upgrades-*.js', (route) => route.abort())
  await page.reload()
  await finishWithoutSolar(page, bills.noSolar)
  await view(page, 'Upgrades')
  await heading(page, 'This page didn’t open')
  await audit(page)
  await page.unroute('**/assets/Upgrades-*.js')
  await click(page, 'Load it again')
  await heading(page, /panels and a battery/)
})

test('The report never contradicts the bill', async ({ page, bills }) => {
  // This home listed nothing for the evening, but its bill shows use then.
  await finishWithSolar(page, bills.nem2)
  await heading(page, 'You buy 34% of your electricity from 4 to 9 pm')
  await page
    .getByRole('link', { name: 'Change what runs in the evening' })
    .click()
  await page.getByLabel('Dryer loads a week').fill('6')
  await click(page, 'Save and return')
  await expect(page).toHaveURL('/summary')
  await heading(page, /^Small changes could save \$\d+–\$\d+ a month$/)
  await expect(
    page
      .getByText('Dry clothes before 4 or after 9 pm', { exact: true })
      .first(),
  ).toBeVisible()
})

test('Solar uses the measured roof, or says it assumed one', async ({
  page,
  bills,
}) => {
  const asked = []
  page.on('request', (request) => {
    if (request.url().endsWith('/api/production'))
      asked.push(request.postDataJSON().planes)
  })
  await finishWithSolar(page, bills.solarBilling)
  assertPlanes(asked, [182, 268])
  await view(page, 'Solar')
  await page.getByRole('button', { name: /Where your solar went/ }).click()
  await expect(page.getByRole('dialog')).toContainText(
    'Your panels’ roof: 22° facing south (70%) and 21° facing west (30%).',
  )
  await click(page, 'Close')
  await expect(page.getByText(/assuming a south-facing roof/)).toHaveCount(0)

  // Another visit, where Google has no model of the roof.
  asked.length = 0
  await page.evaluate(() => localStorage.clear())
  await page.route('**/api/roof', (route) =>
    route.fulfill({ json: { status: 'no-coverage' } }),
  )
  await page.goto('/')
  await upload(page, bills.solarBilling)
  await click(page, 'Yes, continue')
  await click(page, 'This is my roof')
  await page.getByLabel('Panels on your roof').fill('18')
  await expect(page.getByText(/assuming a south-facing roof/)).toBeVisible()
  assertPlanes(asked, [180])
  await fits(page)
  await click(page, 'Continue')
  await pick(page, 'Do you have an electric car?', 'No')
  await pick(page, 'Do you have a home battery?', 'No')
  await click(page, 'See my summary')
  await view(page, 'Solar')
  await expect(page.getByText(/assuming a south-facing roof/)).toBeVisible()
  await fits(page)
  await view(page, 'Upgrades')
  // A battery alone doesn't depend on the roof.
  await pick(page, 'Upgrade to compare', 'Panels')
  await expect(
    page.getByText(/Assuming a south-facing roof at 20°/).first(),
  ).toBeVisible()
  await fits(page)
})

/** Every estimate asked for the same sides of the roof. */
function assertPlanes(asked, directions) {
  expect(asked.length).toBeGreaterThan(0)
  for (const planes of asked)
    expect(planes.map(({ direction }) => direction)).toEqual(directions)
}

test('A home without panels gets its roof checked for upgrades', async ({
  page,
  bills,
}) => {
  let checks = 0
  await page.route('**/api/roof', (route) => {
    checks++
    return route.fulfill({
      json: {
        status: 'none-found',
        planes: [{ tilt: 18, direction: 95, share: 1 }],
      },
    })
  })
  const asked = []
  page.on('request', (request) => {
    if (request.url().endsWith('/api/production'))
      asked.push(request.postDataJSON().planes)
  })
  await finishWithoutSolar(page, bills.noSolar)
  await view(page, 'Upgrades')
  await heading(page, /panels and a battery/)
  assertPlanes(asked, [95])
  // A reload uses the shape we kept, not another of the visitor's tries.
  await page.reload()
  await heading(page, /panels and a battery/)
  expect(checks).toBe(1)
})
