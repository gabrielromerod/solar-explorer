import { analysisPath } from '../shared/contracts/analysis.ts'
import sample from '../samples/sce-sample-bill.json' with { type: 'json' }
import { address, monthlyPdfs } from './bills.mjs'
import {
  click,
  draft,
  expect,
  finishWithoutSolar,
  heading,
  openTestAccount,
  saved,
  test,
  upload,
} from './steps.mjs'

test('Uploading the public PDF reproduces the sample bill', async ({
  page,
}) => {
  await upload(page, 'samples/sce-sample-bill.pdf')
  await heading(page, 'Is this your address?')
  await expect(page.getByText(sample.address)).toBeVisible()
  await expect.poll(async () => (await draft(page))?.bill).toEqual(sample)
})

test('PDF errors are recoverable and two digital months survive reopening the home', async ({
  page,
  bills,
}) => {
  test.slow()
  const { august, tooMany } = await monthlyPdfs()
  const photoRequests = []
  page.on('request', (request) => {
    if (request.url().endsWith('/api/bills/photo'))
      photoRequests.push(request.method())
  })
  for (const [files, reason] of [
    [
      [bills.noSolar, august],
      'Choose one PDF, or up to 10 photos of one bill.',
    ],
    [
      [bills.noSolar, bills.photo],
      'Choose one PDF, or up to 10 photos of one bill.',
    ],
    [
      { ...august, buffer: Buffer.alloc(0) },
      'This file is empty. Choose another copy.',
    ],
    [
      { ...august, buffer: Buffer.from('%PDF-1.7 damaged') },
      'Couldn’t read this PDF. Try another copy.',
    ],
    [
      { ...august, buffer: Buffer.alloc(1_000_000) },
      'Upload a PDF under 1 MB.',
    ],
    [tooMany, 'Choose a PDF with 10 pages or fewer.'],
  ]) {
    await upload(page, files)
    await expect(page.getByRole('alert')).toHaveText(reason)
    await expect(page).toHaveURL('/')
  }
  await finishWithoutSolar(page, bills.noSolar)
  await page.getByRole('link', { name: 'Save this home' }).click()
  await openTestAccount(page)
  await expect(page.getByText('Saved to your account.')).toBeVisible()
  await page.getByRole('link', { name: 'Add this month’s bill' }).click()
  await upload(page, august)
  await expect(page).toHaveURL('/summary')
  await page.goto('/account')
  await click(page, 'Sign out')
  await expect(page).toHaveURL('/sign-in')
  await openTestAccount(page)
  await page.getByRole('link', { name: address }).click()
  await heading(page, address)
  await page.reload()
  await expect(page.getByRole('img', { name: /^Bought/ })).toHaveAccessibleName(
    /July 2026: 812 kWh, August 2026: 812 kWh/,
  )
  expect(await saved(page)).toMatchObject([
    { address, bills: ['2026-07-30', '2026-08-30'] },
  ])
  expect(photoRequests).toEqual([])
})

test('Three non-SCE PDFs leave the guest analysis available', async ({
  page,
  bills,
}) => {
  let starts = 0
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === analysisPath) starts++
  })
  for (let i = 0; i < 3; i++) {
    await upload(page, bills.otherUtility)
    await expect(page.getByRole('alert')).toContainText(
      'Southern California Edison only',
    )
  }
  expect(starts).toBe(0)
  await upload(page, bills.noSolar)
  await heading(page, 'Is this your address?')
  expect(starts).toBe(1)
})
