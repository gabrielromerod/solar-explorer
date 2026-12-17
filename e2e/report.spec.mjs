import {
  audit,
  click,
  expect,
  finishWithoutSolar,
  finishWithSolar,
  fits,
  heading,
  pick,
  test,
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
  await click(page, 'How we got this')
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
