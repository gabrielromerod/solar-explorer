import { billProblems, identifyBill } from '../../shared/bill/identify.ts'
import { parseBill } from '../../shared/bill/parseBill.ts'
import {
  billPhotoPath,
  photoReadResponse,
  photoReadRequest,
  type BillReading,
} from '../../shared/contracts/bill.ts'
import { api } from '../api'
import { inspectBill } from './billFiles'
import { pageImages, photoImage } from './photos'
import { AppError, parseRequest } from '../../shared/contracts/error.ts'

export const digitalOnly =
  import.meta.env?.MODE === 'production' ||
  import.meta.env?.VITE_DIGITAL_ONLY === 'true'
const digitalHelp =
  'Choose the original PDF downloaded from SCE. Photos and scans aren’t supported here.'

/** Sends photos or scanned pages to our server to be read. */
const readImages = (images: string[], signal: AbortSignal) =>
  api.request(billPhotoPath, photoReadResponse, {
    body: parseRequest(photoReadRequest, { images }),
    signal,
  })

/** Reads a PDF on this device. Only a scan, which has no text, is sent. */
async function readPdf(file: File, signal: AbortSignal) {
  const { getDocument } = await import('pdfjs-dist')
  const task = getDocument({ data: await file.arrayBuffer() })
  const stop = () => void task.destroy()
  signal.addEventListener('abort', stop)
  try {
    const pdf = await task.promise
    const pages: string[] = []
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number)
      const { items } = await page.getTextContent()
      pages.push(items.map((item) => ('str' in item ? item.str : '')).join(' '))
    }
    const text = pages.join(' ')
    const check = identifyBill(text)
    if (check === 'unreadable' && digitalOnly)
      throw new AppError('unreadable_bill', { message: digitalHelp })
    if (check === 'unreadable')
      return await readImages(await pageImages(pdf, signal), signal)
    if (check !== 'sce')
      throw new AppError('not_sce_bill', { message: billProblems[check] })
    const bill = parseBill(text)
    if (!bill) throw new AppError('unreadable_bill')
    return bill
  } finally {
    signal.removeEventListener('abort', stop)
    await task.destroy()
  }
}

/** Reads one bill: a PDF, or photos of its pages. */
export async function readBill(
  files: File[],
  signal: AbortSignal,
): Promise<BillReading> {
  if (digitalOnly && files.length > 1)
    throw new AppError('invalid_request', {
      message: 'Choose one PDF at a time.',
    })
  if (digitalOnly && files[0]?.type !== 'application/pdf')
    throw new AppError('unreadable_bill', { message: digitalHelp })
  const checked = []
  for (const file of files.slice(0, 11)) {
    const result = await inspectBill(file)
    if (typeof result === 'string')
      throw new AppError('invalid_request', { message: result })
    checked.push(result)
  }
  signal.throwIfAborted()
  const [first] = checked
  if (!first)
    throw new AppError('invalid_request', {
      message: 'Choose your bill to continue.',
    })
  if (
    checked.length > 10 ||
    (checked.length > 1 && checked.some((f) => f.pages))
  )
    throw new AppError('invalid_request', {
      message: 'Choose one PDF, or up to 10 photos of one bill.',
    })
  if (first.pages) return readPdf(first.file, signal)
  const images: string[] = []
  for (const { file } of checked) {
    signal.throwIfAborted()
    images.push(await photoImage(file))
  }
  return readImages(images, signal)
}
