import { chromium } from '@playwright/test'
import { address, bills as samples } from '../src/bill/samples.mjs'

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
  await browser.close()
  return bills
}
