import AxeBuilder from '@axe-core/playwright'
import { expect, test as base } from '@playwright/test'
import { makeBills } from './bills.mjs'
import { standInForGoogle } from './google.mjs'

// Playwright reads the names of a fixture's needs, so an empty pattern is right.
/* oxlint-disable no-empty-pattern */
const blockedByPolicy = /content.security.policy/i

/** Opens the app without Google, and fails when a page throws or is blocked. */
export const test = base.extend({
  bills: [async ({}, give) => give(await makeBills()), { scope: 'worker' }],
  /** What went wrong on the page. A test can clear what it caused itself. */
  failures: async ({}, give) => give([]),
  page: async ({ page, failures }, give) => {
    page.on('pageerror', (error) => failures.push(error.message))
    page.on('console', (message) => {
      if (blockedByPolicy.test(message.text())) failures.push(message.text())
    })
    await standInForGoogle(page)
    await page.goto('/')
    await give(page)
    expect(failures).toEqual([])
  },
})
export { expect }

export const click = (page, name) =>
  page.getByRole('button', { name, exact: true }).click()
export const pick = (page, question, answer) =>
  page
    .getByRole('group', { name: question })
    .getByRole('radio', { name: answer, exact: true })
    .check()
export const heading = (page, name) =>
  expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
export const upload = (page, bill) =>
  page.getByLabel('Choose a PDF or photo').setInputFiles(bill)
export const step = async (page) => {
  const bar = page.getByRole('progressbar')
  const [value, max] = await Promise.all(
    ['value', 'max'].map((name) => bar.getAttribute(name)),
  )
  return value / max
}

export const draft = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('solar-explorer-draft')))

/**
 * Checks access rules, page scrolling, overflow and the one primary action
 * rule, from small phones to laptops, in both themes.
 */
export async function audit(page) {
  const size = page.viewportSize()
  for (const colorScheme of ['light', 'dark'])
    for (const width of [320, 375, 768, 1280]) {
      await page.setViewportSize({ width, height: 800 })
      await page.emulateMedia({ colorScheme })
      await settle(page)
      const where = [page.url(), width, colorScheme].join(' ')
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
      // The access rules depend on the layout, and there are two of those.
      if (width !== 320 && width !== 1280) continue
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect
        .soft(
          violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
          where,
        )
        .toEqual([])
    }
  await page.setViewportSize(size)
  await page.emulateMedia({ colorScheme: 'light' })
}

/** The page needs a moment to switch between one and two columns. */
const settle = (page) =>
  page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      ),
  )

/**
 * Checks that a screen shows everything at once, without any scrolling. A page
 * with parts that take turns is checked with each of them open.
 */
export async function fits(page) {
  const size = page.viewportSize()
  const parts = page.getByRole('group', { name: 'Show' }).getByRole('button')
  for (const [width, height] of [
    [1280, 720],
    [1024, 768],
    [375, 667],
  ]) {
    await page.setViewportSize({ width, height })
    await settle(page)
    for (let part = 0; part < Math.max(1, await parts.count()); part++) {
      const name = (await parts.count())
        ? await parts.nth(part).innerText()
        : ''
      if (name) await parts.nth(part).click()
      const hidden = await page
        .locator('.studio')
        .evaluate((frame) => frame.scrollHeight - frame.clientHeight)
      expect
        .soft(hidden, [page.url(), name, width, height].join(' '))
        .toBeLessThanOrEqual(0)
    }
  }
  await page.setViewportSize(size)
  await settle(page)
  if (await parts.count()) await parts.first().click()
}

/** Answers everything for a home without panels or a car. */
export async function finishWithoutSolar(page, bill) {
  await upload(page, bill)
  await heading(page, 'Is this your address?')
  await pick(page, 'Do you have solar panels?', 'No')
  await click(page, 'Yes, continue')
  await pick(page, 'Do you have an electric car?', 'No')
  await click(page, 'See my summary')
  await expect(page).toHaveURL('/summary')
}

/** Answers everything for a home with 18 panels. */
export async function finishWithSolar(page, bill) {
  await upload(page, bill)
  await click(page, 'Yes, continue')
  await click(page, 'This is my roof')
  await click(page, 'Yes, continue')
  await pick(page, 'Do you have an electric car?', 'No')
  await pick(page, 'Do you have a home battery?', 'No')
  await click(page, 'See my summary')
  await expect(page).toHaveURL('/summary')
}

export async function openTestAccount(page) {
  await page.getByLabel('Email address').fill('reader@example.com')
  await click(page, 'Email me a sign-in link')
  await heading(page, 'Email isn’t set up here')
  await click(page, 'Open the test account')
  await heading(page, 'Your homes')
}
export const saved = async (page) =>
  (await (await page.request.get('/api/homes')).json()).map((home) => ({
    ...home,
    bills: home.bills.map((bill) => bill.endsOn),
  }))
