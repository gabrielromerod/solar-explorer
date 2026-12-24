import { expect, finishWithSolar, heading, test, upload } from './steps.mjs'

test('The whole path works with only a keyboard', async ({
  page,
  bills,
  browserName,
}) => {
  test.slow()
  // Safari's Tab key skips links and buttons unless Option is held.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  async function reach(target) {
    await expect(target).toBeEnabled()
    for (let press = 0; press < 40; press++) {
      if (await target.evaluate((item) => item === document.activeElement))
        return
      await page.keyboard.press(tab)
    }
    await expect(target).toBeFocused()
  }
  const button = (name) => page.getByRole('button', { name, exact: true })
  const group = (name) => page.getByRole('group', { name })
  async function press(name) {
    await reach(button(name))
    await page.keyboard.press('Enter')
  }
  async function choose(question, steps) {
    const answers = group(question).getByRole('radio')
    await reach(answers.first())
    await page.keyboard.press('Space')
    for (let i = 0; i < steps; i++) await page.keyboard.press('ArrowRight')
    await expect(answers.nth(steps)).toBeChecked()
  }

  await reach(page.getByLabel('Choose a PDF or photo'))
  await upload(page, bills.noSolar)
  await heading(page, 'Is this your address?')
  await choose('Do you have solar panels?', 0)
  await press('Yes, continue')
  await heading(page, 'Is this your roof?')
  await press('This is my roof')
  await heading(page, /We found about 18 panels/)
  await press('More panels')
  await press('Yes, continue')
  await heading(page, 'When was your solar approved?')
  await choose('SCE approved it', 1)
  await press('Continue')
  await heading(page, 'What runs from 4 to 9 pm?')
  await reach(page.getByRole('switch'))
  await page.keyboard.press('Space')
  await choose('Do you have an electric car?', 2)
  await choose('Do you have a home battery?', 1)
  await press('See my summary')
  await expect(page).toHaveURL('/summary')

  const time = page.getByRole('slider')
  await reach(time)
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await expect(time).toHaveAttribute('aria-valuetext', /^12:15 am/)
  const proof = page.getByRole('button', { name: /^How we got this/ }).first()
  await reach(proof)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(proof).toBeFocused()
})

test('A phone on its side scrolls the page and loses nothing', async ({
  page,
  bills,
}) => {
  await finishWithSolar(page, bills.nem2)
  for (const path of ['', '/bill', '/solar', '/upgrades', '/home']) {
    await page.goto('/summary' + path)
    await expect(
      page.getByRole('navigation', { name: 'Summary' }),
    ).toBeVisible()
    await page.setViewportSize({ width: 667, height: 375 })
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    )
    expect.soft(wide, path).toBeLessThanOrEqual(0)
    const last = page.getByRole('link', { name: 'Terms and privacy' })
    await last.scrollIntoViewIfNeeded()
    await expect(last).toBeInViewport()
  }
})

test('High contrast mode still shows what is chosen', async ({
  page,
  bills,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Only Chromium can imitate it')
  await finishWithSolar(page, bills.nem2)
  await page.emulateMedia({ forcedColors: 'active' })
  const chosen = page.getByRole('button', { name: 'Now', exact: true })
  await expect(chosen).toHaveCSS('outline-style', 'solid')
  await page.screenshot({ path: test.info().outputPath('contrast.png') })
})
