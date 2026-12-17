import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { parseBill } from '../shared/bill/parseBill.ts'
import { textOf } from '../shared/bill/samples.mjs'
import { address, makeBills } from './bills.mjs'
import { center, roofs, useGoogle } from './google.mjs'

let bills
const errors = new WeakMap()
const blockedByPolicy = /content.security.policy/i
test.beforeAll(async () => {
  bills = await makeBills()
})
test.beforeEach(async ({ page }) => {
  const failures = []
  errors.set(page, failures)
  page.on('pageerror', (error) => failures.push(error.message))
  page.on('console', (message) => {
    if (blockedByPolicy.test(message.text())) failures.push(message.text())
  })
  await useGoogle(page)
  await page.goto('/')
})
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]))

const click = (page, name) =>
  page.getByRole('button', { name, exact: true }).click()
const pick = (page, question, answer) =>
  page
    .getByRole('group', { name: question })
    .getByRole('radio', { name: answer, exact: true })
    .check()
const heading = (page, name) =>
  expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
const upload = (page, bill) =>
  page.getByLabel('Choose a PDF or photo').setInputFiles(bill)
const step = async (page) => {
  const bar = page.getByRole('progressbar')
  const [value, max] = await Promise.all(
    ['value', 'max'].map((name) => bar.getAttribute(name)),
  )
  return value / max
}

const draft = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('solar-explorer-draft')))

/** Checks access rules, page scrolling, overflow and the one primary action rule. */
async function audit(page) {
  const size = page.viewportSize()
  for (const [width, colorScheme] of [
    [320, 'light'],
    [1280, 'dark'],
  ]) {
    await page.setViewportSize({ width, height: 800 })
    await page.emulateMedia({ colorScheme })
    const where = [page.url(), width, colorScheme].join(' ')
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect
      .soft(
        violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
        where,
      )
      .toEqual([])
    const { overflow, tall, primary } = await page.evaluate(() => {
      const root = document.querySelector('dialog[open]') ?? document
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        tall: document.documentElement.scrollHeight - innerHeight,
        primary: [...root.querySelectorAll('.action')].filter((item) =>
          item.checkVisibility(),
        ).length,
      }
    })
    expect.soft(overflow, where).toBeLessThanOrEqual(0)
    // Only the part inside the frame may scroll, never the whole site.
    expect.soft(tall, where).toBeLessThanOrEqual(0)
    expect.soft(primary, where).toBeLessThanOrEqual(1)
  }
  await page.setViewportSize(size)
  await page.emulateMedia({ colorScheme: 'light' })
}

/** Checks that a screen shows everything at once, without any scrolling. */
async function fits(page) {
  const size = page.viewportSize()
  for (const [width, height] of [
    [1280, 720],
    [1024, 768],
    [375, 667],
  ]) {
    await page.setViewportSize({ width, height })
    const hidden = await page
      .locator('.studio')
      .evaluate((frame) => frame.scrollHeight - frame.clientHeight)
    expect
      .soft(hidden, [page.url(), width, height].join(' '))
      .toBeLessThanOrEqual(0)
  }
  await page.setViewportSize(size)
}

async function finishWithoutSolar(page) {
  await upload(page, bills.noSolar)
  await heading(page, 'Is this your address?')
  await pick(page, 'Do you have solar panels?', 'No')
  await click(page, 'Yes, continue')
  await pick(page, 'Do you have an electric car?', 'No')
  await click(page, 'See my summary')
  await expect(page).toHaveURL('/summary')
}

test('A solar bill skips what it already answers', async ({ page }) => {
  // It checks every screen on the way, which takes a while on a busy computer.
  test.slow()
  await audit(page)
  await upload(page, bills.nem2)
  await heading(page, 'Is this your address?')
  await expect(page.getByText(address)).toBeVisible()
  await expect(page.getByRole('radio')).toHaveCount(0)
  let reached = await step(page)
  await audit(page)
  await click(page, 'Yes, continue')
  await heading(page, 'Is this your roof?')
  expect(await step(page)).toBeGreaterThan(reached)
  reached = await step(page)
  await audit(page)
  await click(page, 'This is my roof')
  await heading(page, 'We found about 18 panels. Is that right?')
  await expect(page.getByText('picture from March 2025')).toBeVisible()
  // 7.2 kW times the 120 kWh that each makes in October.
  await expect(page.getByText(/In a typical October, 18 panels/)).toContainText(
    '860 kWh',
  )
  await fits(page)
  await click(page, 'More panels')
  await expect(page.getByLabel('Panels on your roof')).toHaveValue('19')
  await audit(page)
  await click(page, 'Yes, continue')
  // The bill shows its credit rules, so the date question never appears.
  await heading(page, 'What runs from 4 to 9 pm?')
  expect(await step(page)).toBeGreaterThan(reached)
  await pick(page, 'Do you have an electric car?', 'Planning to')
  await pick(page, 'When would you charge it?', 'After 9 pm')
  await pick(page, 'Do you have a home battery?', 'No')
  await audit(page)
  await fits(page)
  await click(page, 'See my summary')
  for (const view of ['Bill', 'Solar', 'Upgrades', 'Today']) {
    await page
      .getByRole('navigation', { name: 'Summary' })
      .getByRole('link', { name: view })
      .click()
    await expect(page.locator('h1')).toBeFocused()
    await audit(page)
    await fits(page)
  }
})

test('A home without solar never sees solar screens', async ({ page }) => {
  await finishWithoutSolar(page)
  const views = page.getByRole('navigation', { name: 'Summary' })
  await expect(views.getByRole('link')).toHaveText([
    'Today',
    'Bill',
    'Upgrades',
  ])
  await page.goto('/summary/solar')
  await expect(page).toHaveURL('/summary')
  await page.goto('/start/roof')
  await expect(page).toHaveURL('/summary')
  await page.goto('/summary/bill')
  await expect(page.getByText('$331.44')).toBeVisible()
})

test('The home shows what the answers add to it', async ({ page }) => {
  const home = (name) =>
    expect(page.getByRole('img', { name, exact: true })).toBeVisible()
  await upload(page, bills.noSolar)
  await home('A home in daylight')
  await pick(page, 'Do you have solar panels?', 'Yes')
  await home('A home in daylight with solar panels')
  await pick(page, 'Do you have solar panels?', 'No')
  await home('A home in daylight')
  await click(page, 'Yes, continue')
  await home('A home in the evening')
  await pick(page, 'Do you have an electric car?', 'Yes')
  await home('A home in the evening with an electric car charging')
})

test('The date question always leads to an answer', async ({ page }) => {
  await upload(page, bills.nem1)
  await click(page, 'Yes, continue')
  await click(page, 'This is my roof')
  await click(page, 'Yes, continue')
  await heading(page, 'When was your solar approved?')
  await pick(page, 'SCE approved it', 'After April 14, 2023')
  await pick(page, 'Did your installer apply before April 15, 2023?', 'Yes')
  await fits(page)
  await pick(page, 'SCE approved it', 'Not sure')
  await pick(page, 'Did you move in before the panels were installed?', 'Yes')
  await click(page, 'Continue')
  // One answer is still missing, so the page stays.
  await expect(page).toHaveURL('/start/solar')
  await pick(page, 'When did you move in?', 'Before July 2017')
  await fits(page)
  await audit(page)
  await click(page, 'Continue')
  await pick(page, 'Do you have an electric car?', 'No')
  await pick(page, 'Do you have a home battery?', 'No')
  await click(page, 'See my summary')
  await expect(
    page.getByRole('listitem').filter({ hasText: /NEM.2\), assumed/ }),
  ).toBeVisible()
  // Phones show the house and the answers in their own view.
  await page.setViewportSize({ width: 375, height: 812 })
  await page.getByRole('link', { name: 'Home', exact: true }).click()
  await expect(
    page.getByRole('listitem').filter({ hasText: /NEM.2\), assumed/ }),
  ).toBeVisible()
})

test('The roof check explains every outcome', async ({ page }) => {
  const asked = []
  let answer = { json: roofs.noneFound }
  await page.route('**/api/roof', (route) => {
    asked.push(route.request().postDataJSON().center)
    return route.fulfill(answer)
  })
  const shapes = () => page.evaluate(() => window.testMap.shapes.size)
  async function move(lat, lng) {
    // Nobody can confirm a roof before its picture arrives.
    await expect(
      page.getByRole('button', { name: 'This is my roof' }),
    ).toBeEnabled()
    await page.evaluate((to) => window.testMap.moveCamera({ center: to }), {
      lat,
      lng,
    })
  }
  const count = page.getByLabel('Panels on your roof')
  await upload(page, bills.nem2)
  await click(page, 'Yes, continue')
  await heading(page, 'Is this your roof?')
  await fits(page)
  // The check uses the place where the person left the map.
  await move(33.8761, -117.5671)
  await click(page, 'This is my roof')
  await expect(page.getByText(/We didn’t see any/)).toBeVisible()
  expect(asked).toEqual([{ latitude: 33.8761, longitude: -117.5671 }])
  await expect(count).toHaveValue('')
  await audit(page)
  await fits(page)
  await click(page, 'Continue')
  // A count is still missing, so the page stays.
  await expect(page).toHaveURL('/start/roof')

  answer = { json: roofs.wrongBuilding }
  await click(page, 'Check a different roof')
  await move(33.877, -117.568)
  await click(page, 'This is my roof')
  await expect(page.getByText(/match that spot to a building/)).toBeVisible()

  answer = {
    status: 429,
    json: {
      code: 'too_many_requests',
      message: 'You’ve reached the limit. Try again in 3 hours.',
      retryable: true,
    },
  }
  await click(page, 'Check a different roof')
  await move(33.878, -117.569)
  await click(page, 'This is my roof')
  await expect(page.getByText(/reached the limit/)).toBeVisible()

  answer = { json: roofs.found }
  await click(page, 'Check a different roof')
  await move(33.879, -117.57)
  await click(page, 'This is my roof')
  await expect(count).toHaveValue('18')
  await expect.poll(shapes).toBe(2)
  const kept = async () => (await draft(page)).panelEstimate
  const google = { count: 18, status: 'estimated', source: 'google' }
  await expect.poll(kept).toEqual(google)
  // A reload keeps Google's estimate, and then a number that was only typed.
  await page.reload()
  await heading(page, 'Check your panel estimate')
  await expect(count).toHaveValue('18')
  await audit(page)
  await count.fill('21')
  await page.reload()
  await expect(count).toHaveValue('21')
  expect(await kept()).toEqual({ ...google, count: 21, source: 'user' })
  await click(page, 'Check a different roof')
  await click(page, 'This is my roof')
  await expect(count).toHaveValue('18')
  await count.fill('21')
  await click(page, 'Yes, continue')
  expect(await kept()).toEqual({
    count: 21,
    status: 'confirmed',
    source: 'user',
  })
  await heading(page, 'What runs from 4 to 9 pm?')
  // Going back keeps the count and the outlines, without a second check.
  const checks = asked.length
  await page.goBack()
  await expect(count).toHaveValue('21')
  await expect.poll(shapes).toBe(2)
  expect(asked).toHaveLength(checks)
})

test('Without a map, the person enters the count', async ({ page }) => {
  await page.route('https://maps.googleapis.com/**', (route) => route.abort())
  await upload(page, bills.nem2)
  await click(page, 'Yes, continue')
  await heading(page, 'How many panels are on your roof?')
  await audit(page)
  // Google can also load and then refuse the key.
  await useGoogle(page)
  await page.reload()
  await heading(page, 'Is this your roof?')
  await page.evaluate(() => window.gm_authFailure())
  await heading(page, 'How many panels are on your roof?')
  await page.getByLabel('Panels on your roof').fill('12')
  await expect(page.getByText(/12 panels could make/)).toBeVisible()
  await click(page, 'Continue')
  await heading(page, 'What runs from 4 to 9 pm?')
})

test('Address suggestions work with a keyboard', async ({ page }) => {
  await upload(page, bills.nem2)
  await click(page, 'Use a different address')
  const field = page.getByRole('combobox', { name: 'Home address' })
  await field.pressSequentially('1200')
  const options = page.getByRole('option')
  await expect(options).toHaveText([
    '1200 Main St, Corona, CA',
    '1200 Main St, Covina, CA',
  ])
  await expect(page.getByText('Google Maps', { exact: true })).toBeVisible()
  await audit(page)
  expect((await page.evaluate(() => window.searches)).at(-1)).toMatchObject({
    includedRegionCodes: ['us'],
    locationRestriction: { west: -120.294, north: 38.491 },
  })
  await field.press('Escape')
  await expect(options).toHaveCount(0)
  await field.press('5')
  expect(await options.filter({ hasText: '1200 Main St' }).count()).toBe(0)
  await field.press('Backspace')
  await expect(options).toHaveCount(2)
  await field.press('ArrowDown')
  await field.press('ArrowDown')
  await expect(options.last()).toHaveAttribute('aria-selected', 'true')
  await field.press('Enter')
  await expect(field).toHaveValue('1200 Main St, Covina, CA')
  await expect(options).toHaveCount(0)
  await field.press('Enter')
  await heading(page, 'Is this your roof?')
  expect(await draft(page)).toMatchObject({
    address: '1200 Main St, Covina, CA',
    placeId: 'test-place',
    center,
  })
})

test('An address outside SCE’s area offers the one on the bill', async ({
  page,
}) => {
  const answer = (response) =>
    page.route('**/api/address', (route) => route.fulfill(response))
  await upload(page, bills.nem2)
  await answer({
    json: {
      address: '1 World Way, Los Angeles, CA 90045',
      placeId: 'elsewhere',
      center,
      inSceArea: false,
    },
  })
  await click(page, 'Use a different address')
  await page.getByLabel('Home address').fill('1 World Way, Los Angeles')
  await click(page, 'Use this address')
  await expect(page.getByRole('alert')).toContainText(
    'SCE may not serve this address',
  )
  await expect(
    page.getByRole('button', { name: 'Use it anyway' }),
  ).toBeVisible()
  await audit(page)
  await fits(page)
  await click(page, 'Use the address on my bill')
  await expect(page.getByRole('alert')).toHaveCount(0)
  // A home that Google can't find still gets its report.
  await answer({
    status: 404,
    json: {
      code: 'not_found',
      message: 'We couldn’t find that home.',
      retryable: false,
    },
  })
  await click(page, 'Yes, continue')
  await expect(page.getByRole('alert')).toHaveText(
    'We couldn’t find that home.',
  )
  await audit(page)
  await fits(page)
  await click(page, 'Continue without a map')
  await expect(page).toHaveURL('/start/roof')
  expect(await draft(page)).toMatchObject({ address, center: null })
})

test('Reload and Back keep every answer', async ({ page }) => {
  await upload(page, bills.noSolar)
  await pick(page, 'Do you have solar panels?', 'No')
  await click(page, 'Use a different address')
  await page.getByLabel('Home address').fill('9 Half Typed')
  await page.reload()
  await expect(page.getByLabel('Home address')).toHaveValue('9 Half Typed')
  await expect(
    page.getByRole('radio', { name: 'No', exact: true }),
  ).toBeChecked()
  await click(page, 'Use the address on my bill')
  await click(page, 'Yes, continue')
  await click(page, 'More dryer loads')
  await page.goBack()
  await heading(page, 'Is this your address?')
  await expect(
    page.getByRole('radio', { name: 'No', exact: true }),
  ).toBeChecked()
  await page.goForward()
  await expect(page.getByLabel('Dryer loads a week')).toHaveValue('1')
  await page.goto('/')
  await heading(page, 'Your last analysis is still here')
  await audit(page)
  await page.getByRole('link', { name: 'Continue' }).click()
  await expect(page).toHaveURL('/start/habits')
})

test('Editing an answer returns to the same view', async ({ page }) => {
  await finishWithoutSolar(page)
  await page
    .getByRole('navigation', { name: 'Summary' })
    .getByRole('link', { name: 'Upgrades' })
    .click()
  await page.getByRole('link', { name: 'Change electric car' }).click()
  await expect(page.getByRole('progressbar')).toHaveCount(0)
  await pick(page, 'Do you have an electric car?', 'Yes')
  await pick(page, 'When do you usually charge it?', 'From 4 to 9 pm')
  await audit(page)
  await click(page, 'Save and return')
  await expect(page).toHaveURL('/summary/upgrades')
  // Adding panels opens only the steps that this answer makes necessary.
  await page.getByRole('link', { name: 'Change address' }).click()
  await pick(page, 'Do you have solar panels?', 'Yes')
  await click(page, 'Save and return')
  await click(page, 'This is my roof')
  await click(page, 'Save and return')
  await pick(page, 'SCE approved it', 'Before July 2017')
  await click(page, 'Save and return')
  await pick(page, 'Do you have a home battery?', 'Yes')
  await click(page, 'Save and return')
  await expect(page).toHaveURL('/summary/upgrades')
  await page.getByRole('link', { name: 'Change address' }).click()
  await pick(page, 'Do you have solar panels?', 'No')
  await expect(page.getByRole('status')).toHaveText(
    'Your panel count and solar approval date were removed.',
  )
})

test('Other documents are refused with a reason', async ({ page }) => {
  for (const [bill, message] of [
    [
      bills.otherUtility,
      'We currently support Southern California Edison only. More utilities are coming soon.',
    ],
    [bills.lease, /doesn’t look like an electricity bill/],
    [
      { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') },
      'Choose a PDF, JPG or PNG.',
    ],
  ]) {
    await upload(page, bill)
    await expect(page.getByRole('alert')).toHaveText(message)
    await expect(page).toHaveURL('/')
  }
  await audit(page)
})

test('Photos and scans go to the reader as images', async ({ page }) => {
  // The test server has no reader, so it says what to do instead.
  await upload(page, bills.photo)
  await expect(page.getByRole('alert')).toHaveText(
    'We can’t read photos or scans right now. Try the PDF from sce.com.',
  )
  let sent
  await page.route('**/api/bills/photo', (route) => {
    sent = route.request().postDataJSON().images
    return route.fulfill({ json: parseBill(textOf('noSolar')) })
  })
  for (const bill of [bills.photo, bills.scan]) {
    await page.goto('/')
    if (bill === bills.scan) {
      await click(page, 'Start over')
      await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Start over' })
        .click()
    }
    await upload(page, bill)
    await heading(page, 'Is this your address?')
    await expect(page.getByText(address)).toBeVisible()
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatch(/^\/9j\//)
    expect(sent[0].length).toBeGreaterThan(20_000)
  }
})

test('Reading says who sees a photo, and can be canceled', async ({ page }) => {
  // The notice is there before anyone chooses a file.
  await expect(
    page.getByLabel('Choose a PDF or photo'),
  ).toHaveAccessibleDescription(/Photos and scanned PDFs are read by Meta/)
  await page.route('**/api/bills/photo', () => {})
  await upload(page, bills.photo)
  await expect(page.getByLabel('Reading your bill')).toBeVisible()
  await audit(page)
  await click(page, 'Cancel')
  await expect(page.getByLabel('Choose a PDF or photo')).toBeEnabled()
  await expect(page.getByRole('alert')).toHaveCount(0)
  // Canceling keeps the free analysis.
  await upload(page, bills.noSolar)
  await heading(page, 'Is this your address?')
})

test('Start over asks first and clears this browser', async ({ page }) => {
  await finishWithoutSolar(page)
  await page.goto('/')
  await click(page, 'Start over')
  await audit(page)
  await click(page, 'Keep my analysis')
  await heading(page, 'Your last analysis is still here')
  await click(page, 'Start over')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Start over' })
    .click()
  await heading(page, /Find out why/)
  await page.reload()
  await heading(page, /Find out why/)
  // The same bill can be analyzed again, but another one needs an account.
  await upload(page, bills.nem2)
  await expect(page.getByRole('alert')).toHaveText(
    'Create a free account to add more bills.',
  )
  await audit(page)
  await fits(page)
  await upload(page, bills.noSolar)
  await heading(page, 'Is this your address?')
})

test('Steps and pages without their data open the right one', async ({
  page,
}) => {
  for (const path of ['/start/address', '/start/habits', '/summary/solar']) {
    await page.goto(path)
    await expect(page).toHaveURL('/')
  }
  await page.goto('/homes')
  await expect(page).toHaveURL('/sign-in')
  await audit(page)
  await page.goto('/terms')
  await heading(page, 'Terms and privacy')
  for (const company of [
    'Meta',
    'Google',
    'National Laboratory of the Rockies',
    'Resend',
  ])
    await expect(
      page.getByRole('listitem').filter({ hasText: company }),
    ).toHaveCount(1)
  await audit(page)
  await page.goto('/signed-in?error=expired')
  await heading(page, 'This sign-in link has expired')
  await audit(page)
})

test('Injected scripts never run', async ({ page, request }) => {
  const policies = []
  for (let i = 0; i < 2; i++) {
    const response = await request.get('/')
    const policy = response.headers()['content-security-policy']
    const [, nonce] = policy.match(/script-src 'nonce-([^']+)'/)
    expect(await response.text()).toContain(`nonce="${nonce}"`)
    policies.push(policy)
  }
  expect(policies[0]).not.toBe(policies[1])
  expect((await request.get('/index.html')).status()).toBe(404)

  // A script that reached the page's HTML, and a handler added by markup.
  await page.route('/', async (route) => {
    const response = await route.fetch()
    const html = await response.text()
    await route.fulfill({
      response,
      body: html.replace(
        '<body>',
        '<body><script>window.injected = "script"</script>',
      ),
    })
  })
  await page.reload()
  await heading(page, /Find out why/)
  const reached = await page.evaluate(async () => {
    const box = document.createElement('div')
    box.innerHTML =
      '<img src="/missing.png" onerror="window.injected = \'handler\'">'
    document.body.append(box)
    await new Promise((resolve) => setTimeout(resolve, 300))
    return fetch('https://example.com', { mode: 'no-cors' }).then(
      () => true,
      () => false,
    )
  })
  expect(await page.evaluate(() => window.injected)).toBeUndefined()
  expect(reached).toBe(false)
  // These were on purpose. Every other test fails if the policy blocks us.
  expect(errors.get(page).length).toBeGreaterThanOrEqual(3)
  errors.get(page).length = 0
})

test('The old journeys open the start page', async ({ page }) => {
  for (const path of ['/outage', '/grid', '/ev', '/solar', '/report/goals']) {
    await page.goto(path)
    await expect(page).toHaveURL('/')
  }
})

test('The email step handles waiting, limits and expired links', async ({
  page,
}) => {
  // The test server can't send email, so these answers stand in for it.
  let status = 429
  await page.route('**/api/account/mode', (route) =>
    route.fulfill({ json: { local: false } }),
  )
  await page.route('**/api/auth/sign-in/magic-link', (route) =>
    route.fulfill({ status, json: {} }),
  )
  await page.clock.install()
  await page.goto('/sign-in')
  await page.getByLabel('Email address').fill('reader@gmail.com')
  await click(page, 'Email me a sign-in link')
  await expect(page.getByRole('alert')).toHaveText(
    'That’s a lot of links. Wait a minute and try again.',
  )
  status = 200
  await click(page, 'Email me a sign-in link')
  await heading(page, 'Check your email')
  await expect(page.locator('h1')).toBeFocused()
  await expect(page.getByRole('link', { name: 'Open Gmail' })).toBeVisible()
  await expect(
    page.getByRole('button', { name: /Send again in/ }),
  ).toBeVisible()
  await audit(page)
  await fits(page)
  await page.clock.runFor(31_000)
  await click(page, 'Send another link')
  await expect(page.getByRole('status')).toContainText('We sent a new link')
  let checks = 0
  page.on('request', (request) => {
    if (request.url().includes('/get-session')) checks++
  })
  await page.clock.runFor(5 * 60_000)
  await heading(page, 'That link has expired')
  // This tab looked for the sign-in until the link expired, and then stopped.
  expect(checks).toBeGreaterThan(0)
  checks = 0
  await page.clock.runFor(60_000)
  expect(checks).toBe(0)
  await audit(page)
  await click(page, 'Send a new link')
  await heading(page, 'Check your email')
})

async function openTestAccount(page) {
  await page.getByLabel('Email address').fill('reader@example.com')
  await click(page, 'Email me a sign-in link')
  await heading(page, 'Email isn’t set up here')
  await click(page, 'Open the test account')
  await heading(page, 'Your homes')
}
const saved = async (page) =>
  (await (await page.request.get('/api/homes')).json()).map((home) => ({
    ...home,
    bills: home.bills.map((bill) => bill.endsOn),
  }))

test('Signing in saves the home and its next bills', async ({ page }) => {
  test.slow()
  await finishWithoutSolar(page)
  await page.getByRole('link', { name: 'Save this home' }).click()
  await heading(page, 'Save this home')
  await expect(page.getByText(address)).toBeVisible()
  await audit(page)
  await fits(page)
  await page.getByLabel('Email address').fill('reader@example.com')
  await click(page, 'Email me a sign-in link')
  await heading(page, 'Email isn’t set up here')
  await audit(page)
  await click(page, 'Use a different email')
  await expect(page.getByLabel('Email address')).toHaveValue(
    'reader@example.com',
  )
  await openTestAccount(page)
  await expect(page.getByText('Saved to your account.')).toBeVisible()
  await expect(page.getByRole('link', { name: address })).toHaveCount(1)
  await audit(page)
  expect(await saved(page)).toMatchObject([
    { address, bills: ['2026-07-30'], answers: { hasPanels: 'no' } },
  ])

  // The next bill goes to the same home, without asking everything again.
  await page.getByRole('link', { name: 'Add this month’s bill' }).click()
  const next = { ...parseBill(textOf('noSolar')) }
  Object.assign(next, { startsOn: '2026-08-01', endsOn: '2026-08-30' })
  await page.route('**/api/bills/photo', (route) =>
    route.fulfill({ json: next }),
  )
  await upload(page, bills.photo)
  await expect(page).toHaveURL('/summary')
  expect((await saved(page))[0].bills).toEqual(['2026-07-30', '2026-08-30'])

  await page.goto('/homes')
  await page.getByRole('link', { name: address }).click()
  await heading(page, address)
  await expect(page.getByRole('row')).toHaveCount(3)
  await expect(
    page.getByRole('row', { name: 'July 2026 812 kWh' }),
  ).toContainText('38%')
  await audit(page)
  await fits(page)

  // A change in another tab is never overwritten without asking.
  await click(page, 'See this home’s summary')
  await expect(page).toHaveURL('/summary')
  const [home] = await saved(page)
  const { id, bills: _bills, ...update } = home
  await page.request.put('/api/homes/' + id, {
    headers: { origin: new URL(page.url()).origin },
    data: {
      ...update,
      answers: {
        ...home.answers,
        habits: { ...home.answers.habits, dryerLoads: 5 },
      },
    },
  })
  await page.goto('/start/habits?edit=today')
  await page.getByLabel('Air conditioning is on').click()
  await page.goto('/summary')
  await expect(page.getByRole('alert')).toContainText('another tab')
  await click(page, 'Open the newest version')
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect((await saved(page))[0].answers.habits.dryerLoads).toBe(5)

  await page.goto('/')
  await expect(page).toHaveURL('/homes')
  await page.goto('/account')
  await heading(page, 'Your account')
  await audit(page)
  await click(page, 'Sign out')
  await expect(page).toHaveURL('/sign-in')
  await heading(page, 'Sign in')
  expect(
    await page.evaluate(() => localStorage.getItem('solar-explorer-draft')),
  ).toBeNull()
})

test('A solar home moves into the account with its roof answers', async ({
  page,
}) => {
  await upload(page, bills.nem2)
  await click(page, 'Yes, continue')
  await click(page, 'This is my roof')
  await page.getByLabel('Panels on your roof').fill('21')
  await click(page, 'Yes, continue')
  await pick(page, 'Do you have an electric car?', 'No')
  await pick(page, 'Do you have a home battery?', 'Yes')
  await click(page, 'See my summary')
  await page.getByRole('link', { name: 'Save this home' }).click()
  await openTestAccount(page)
  await expect(page.getByText('Saved to your account.')).toBeVisible()
  const [home] = await saved(page)
  expect(home).toMatchObject({
    address,
    placeId: 'test-place',
    bills: ['2026-10-28'],
    answers: {
      panelEstimate: { count: 21, status: 'confirmed', source: 'user' },
      habits: { battery: true },
    },
  })
  expect(home).not.toHaveProperty('center')

  // The account has no location, so the roof step looks it up again.
  await page.getByRole('link', { name: address }).click()
  await click(page, 'See this home’s summary')
  await page.getByRole('link', { name: 'Change panels, 21' }).click()
  await expect(page.getByLabel('Panels on your roof')).toHaveValue('21')
  await expect(
    page.getByRole('region', { name: 'Satellite map of your roof' }),
  ).toBeVisible()
  await audit(page)
  await fits(page)
  await click(page, 'Save and return')
  await expect(page).toHaveURL('/summary')
})

test('Two tabs save one home, and deleting the account ends both', async ({
  page,
}) => {
  await finishWithoutSolar(page)
  const other = await page.context().newPage()
  await other.goto('/summary')
  await page.goto('/sign-in')
  await openTestAccount(page)
  await other.reload()
  for (const tab of [page, other])
    await expect(tab.getByText('Saved to your account.')).toBeVisible()
  expect(await saved(page)).toHaveLength(1)

  // Deleting the account asks first, and ends the other tab's session too.
  await page.goto('/account')
  await click(page, 'Delete account')
  await audit(page)
  await click(page, 'Keep my account')
  await click(page, 'Delete account')
  await click(page, 'Delete everything')
  await expect(page).toHaveURL('/sign-in')
  expect((await page.request.get('/api/homes')).status()).toBe(401)
  await expect(
    other.getByRole('navigation', { name: 'Site' }).getByText('Sign in'),
  ).toBeVisible()
})
