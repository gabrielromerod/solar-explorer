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

/** Print a second month and exercise the exact PDF page boundary. */
export async function monthlyPdfs() {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    const august = samples.noSolar
      .join(' ')
      .replace('07/01/26 to 07/30/26', '08/01/26 to 08/30/26')
    await page.setContent(
      `<p>${august}</p>` +
        '<p style="break-before:page">Additional notices</p>'.repeat(10),
    )
    const pdf = async (pages) => ({
      name: 'august.pdf',
      mimeType: 'application/pdf',
      buffer: await page.pdf({ pageRanges: '1-' + pages }),
    })
    return { august: await pdf(10), tooMany: await pdf(11) }
  } finally {
    await browser.close()
  }
}
