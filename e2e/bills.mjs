import { chromium } from '@playwright/test'

// Synthetic documents. None of this comes from a real customer.
export const address = '24601 Test Ave, Murrieta, CA 92562'
const lines = {
  solar: [
    'Southern California Edison (SCE)',
    'Service address: ' + address,
    'Billing period: 09/14/26 to 10/13/26',
    'Your rate: TOU-D-4-9PM',
    'Amount due $119.80',
    'Net Energy Metering (NEM) Nonbypassable charges',
    'Net kWh: 41',
    'On peak 96 -12 84',
    'Mid peak 40 -6 34',
    'Off peak 150 -180 -30',
    'Super off peak 25 -72 -47',
  ],
  noSolar: [
    'Southern California Edison (SCE)',
    'Service address: ' + address,
    'Billing period: 07/01/26 to 07/31/26',
    'Your rate: TOU-D-4-9PM',
    'Electricity purchased: 812 kWh',
    'Amount due $331.44',
  ],
  otherUtility: [
    'San Diego Gas & Electric',
    'Electric service',
    'Service address: 1 Test Way, San Diego, CA 92101',
    'Billing period: 10/01/26 to 10/31/26',
    'Total usage: 402 kWh',
    'Total due: $188.10',
  ],
  lease: [
    'Apartment lease agreement between the landlord and the tenant for twelve months.',
    'Rent is payable on the first day of each month.',
  ],
}
lines.solarNoProgram = lines.solar.map((line) =>
  line.replace(' Nonbypassable charges', ''),
)

/** Makes each document as a PDF. Only Chromium can print one. */
export async function makeBills() {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  const bills = {}
  for (const [name, text] of Object.entries(lines)) {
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
