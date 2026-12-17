import type { BillReading } from '../../shared/contracts/reading.ts'
import { readerDown } from '../../shared/contracts/error.ts'
import { inspectBill } from './billFiles'
import { billProblems, identifyBill } from './identify'
import { parseBill } from './parseBill'

/** A problem the person can act on. Its message is shown as written. */
export class BillProblem extends Error {}

async function pdfText(file: File, signal: AbortSignal) {
  const { getDocument } = await import('pdfjs-dist')
  const task = getDocument({ data: await file.arrayBuffer() })
  try {
    const pdf = await task.promise
    const pages: string[] = []
    for (let number = 1; number <= pdf.numPages; number++) {
      signal.throwIfAborted()
      const page = await pdf.getPage(number)
      const { items } = await page.getTextContent()
      pages.push(items.map((item) => ('str' in item ? item.str : '')).join(' '))
    }
    return pages.join(' ')
  } finally {
    await task.destroy()
  }
}

/** Reads one bill: a PDF, or photos of its pages. */
export async function readBill(
  files: File[],
  signal: AbortSignal,
): Promise<BillReading> {
  const checked = []
  for (const file of files.slice(0, 11)) {
    const result = await inspectBill(file)
    if (typeof result === 'string') throw new BillProblem(result)
    checked.push(result)
  }
  signal.throwIfAborted()
  const [first] = checked
  if (!first) throw new BillProblem('Choose your bill to continue.')
  const pdfs = checked.filter((file) => file.pages)
  if (checked.length > 10 || (pdfs.length && checked.length > 1))
    throw new BillProblem('Choose one PDF, or up to 10 photos of one bill.')
  if (!first.pages) throw new BillProblem(readerDown)
  const text = await pdfText(first.file, signal)
  const check = identifyBill(text)
  if (check === 'unreadable') throw new BillProblem(readerDown)
  if (check !== 'sce') throw new BillProblem(billProblems[check])
  const bill = parseBill(text)
  if (!bill) throw new BillProblem(billProblems.unreadable)
  return bill
}
