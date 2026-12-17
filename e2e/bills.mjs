import { chromium } from '@playwright/test'
import { address, bills as samples } from '../shared/bill/samples.mjs'

export { address }

/** Makes each document as a PDF. Only Chromium can print one. */
export async function makeBills() {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  const bills = {}
  for (const [name, text] of Object.entries(samples)) {
    await page.setContent(text.map((line) => `<p>${line}</p>`).join(''))
    bills[name] = {
      name: name + '.pdf',
      mimeType: 'application/pdf',
      buffer: await page.pdf(),
    }
  }
  // A photo of the first page, and the same image as a PDF without any text.
  await page.setContent(
    samples.noSolar.map((line) => `<p>${line}</p>`).join(''),
  )
  const photo = await page.screenshot({ type: 'jpeg', fullPage: true })
  bills.photo = { name: 'bill.jpg', mimeType: 'image/jpeg', buffer: photo }
  await page.setContent(
    `<img src="data:image/jpeg;base64,${photo.toString('base64')}" width="600">`,
  )
  bills.scan = {
    name: 'scan.pdf',
    mimeType: 'application/pdf',
    buffer: await page.pdf(),
  }
  await browser.close()
  return bills
}
