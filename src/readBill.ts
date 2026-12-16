import {
  billDraft,
  extractPath,
  documentRequest,
  scanResult,
  ocrPath,
} from '../shared/contracts/bill.ts'
import { parseBill } from './parseBill'
import { billProblems, identifyBill, isSceProvider } from './bill/identify'
import type { BillFile } from './billFiles'

async function compress(canvas: HTMLCanvasElement) {
  const body = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.78),
  )
  if (!body || body.size > 2000000) throw Error('Photo too large')
  return body
}
async function scan(canvas: HTMLCanvasElement, signal: AbortSignal) {
  const body = await compress(canvas)
  const response = await fetch(ocrPath, { method: 'POST', body, signal })
  if (!response.ok) throw Error('Unable to scan')
  return scanResult.parse(await response.json()).text
}
async function draw(file: File, canvas: HTMLCanvasElement) {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, 2000 / Math.max(image.width, image.height))
  canvas.width = image.width * scale
  canvas.height = image.height * scale
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
}
async function read(file: File, signal: AbortSignal) {
  const canvas = document.createElement('canvas')
  if (file.type !== 'application/pdf') {
    await draw(file, canvas)
    return scan(canvas, signal)
  }
  const { getDocument } = await import('pdfjs-dist')
  const task = getDocument({ data: await file.arrayBuffer() })
  try {
    const pdf = await task.promise
    let text = ''
    for (let i = 1; i <= pdf.numPages; i++) {
      signal.throwIfAborted()
      const page = await pdf.getPage(i)
      const data = await page.getTextContent()
      const words = data.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
      if (words.trim().length >= 60) {
        text += ' ' + words
        continue
      }
      const size = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({
        scale: 1900 / Math.max(size.width, size.height),
      })
      canvas.width = viewport.width
      canvas.height = viewport.height
      await page.render({ canvas, viewport }).promise
      text += ' ' + (await scan(canvas, signal))
    }
    return text
  } finally {
    await task.destroy()
  }
}
function encode(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1]!)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}
async function extract(payload: unknown, signal: AbortSignal) {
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
    throw Error(
      failure.data?.code === 'not-bill'
        ? billProblems['not-a-bill']
        : failure.data?.code === 'unreadable'
          ? billProblems.unreadable
          : 'The bill reader isn’t available right now. Try the PDF from sce.com.',
    )
  }
  const bill = billDraft.parse(await response.json())
  if (!isSceProvider(bill.provider)) throw Error(billProblems['other-utility'])
  return bill
}
export function readStatement(text: string) {
  const check = identifyBill(text)
  if (check !== 'sce') throw Error(billProblems[check])
  return parseBill(text)
}
export async function readBills(
  items: BillFile[],
  signal: AbortSignal,
  cloud: boolean,
) {
  const records = []
  const photos = []
  for (const item of items) {
    signal.throwIfAborted()
    if (cloud) {
      if (item.pages)
        records.push(await extract({ pdf: await encode(item.file) }, signal))
      else {
        const canvas = document.createElement('canvas')
        await draw(item.file, canvas)
        photos.push(await encode(await compress(canvas)))
      }
      continue
    }
    const text = await read(item.file, signal)
    if (item.pages) records.push(readStatement(text))
    else photos.push(text)
  }
  if (photos.length)
    records.push(
      cloud
        ? await extract({ images: photos }, signal)
        : readStatement(photos.join(' ')),
    )
  return records
}
