import {
  billDraft,
  documentRequest,
  extractionFailure,
  extractPath,
  type Home,
} from '../../shared/contracts/bill.ts'
import type { DraftBill } from '../draft/draft'
import { inspectBill } from '../billFiles'
import { parseBill } from '../parseBill'
import { billProblems, identifyBill, isSceProvider } from './identify'
import { solarOnBill } from './solar'

/** A problem the person can act on. Its message is shown as written. */
export class BillProblem extends Error {}

const readerDown =
  'We can’t read photos or scans right now. Try the PDF from sce.com.'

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

function encode(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1]!)
    reader.onerror = () => reject(reader.error!)
    reader.readAsDataURL(blob)
  })
}

async function shrinkPhoto(file: File) {
  const image = await createImageBitmap(file).catch(() => {
    throw new BillProblem(billProblems.unreadable)
  })
  const canvas = document.createElement('canvas')
  try {
    const scale = Math.min(1, 2000 / Math.max(image.width, image.height))
    canvas.width = image.width * scale
    canvas.height = image.height * scale
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    const photo = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.78),
    )
    if (!photo || photo.size > 2000000)
      throw new BillProblem(billProblems.unreadable)
    return photo
  } finally {
    image.close()
    canvas.width = canvas.height = 0
  }
}

/** Sends photos or a scanned PDF to the bill reader on our server. */
async function readScan(payload: unknown, signal: AbortSignal) {
  const response = await fetch(extractPath, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(documentRequest.parse(payload)),
    signal,
  })
  if (!response.ok) {
    const failure = extractionFailure.safeParse(
      await response.json().catch(() => null),
    )
    const code = failure.data?.code
    throw new BillProblem(
      code === 'not-bill'
        ? billProblems['not-a-bill']
        : code === 'unreadable'
          ? billProblems.unreadable
          : readerDown,
    )
  }
  const facts = billDraft.parse(await response.json())
  if (!isSceProvider(facts.provider))
    throw new BillProblem(billProblems['other-utility'])
  return toBill('', facts)
}

function toBill(text: string, found: Partial<Home>): DraftBill {
  const facts = billDraft.parse({ ...found, zip: found.zip || undefined })
  return { facts, ...solarOnBill(text, facts) }
}

/** Reads one bill: a PDF, or photos of its pages. */
export async function readBill(
  files: File[],
  signal: AbortSignal,
): Promise<DraftBill> {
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
  if (!first.pages) {
    const images = []
    for (const { file } of checked)
      images.push(await encode(await shrinkPhoto(file)))
    return readScan({ images }, signal)
  }
  const text = await pdfText(first.file, signal)
  const check = identifyBill(text)
  if (check === 'unreadable')
    return readScan({ pdf: await encode(first.file) }, signal)
  if (check !== 'sce') throw new BillProblem(billProblems[check])
  return toBill(text, parseBill(text))
}
