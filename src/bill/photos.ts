import type { PDFDocumentProxy } from 'pdfjs-dist'
import { failures } from '../../shared/contracts/error.ts'
import { BillProblem } from './problem'

const longestSide = 2000
const maxBytes = 2000000

function encode(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1]!)
    reader.onerror = () => reject(reader.error!)
    reader.readAsDataURL(blob)
  })
}

/** Draws one page on a canvas and returns it as a JPEG in base64. */
async function toJpeg(
  width: number,
  height: number,
  draw: (canvas: HTMLCanvasElement) => void | Promise<void>,
) {
  const canvas = document.createElement('canvas')
  try {
    canvas.width = width
    canvas.height = height
    await draw(canvas)
    const photo = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.78),
    )
    if (!photo || photo.size > maxBytes)
      throw new BillProblem(failures.unreadable_bill.message)
    return await encode(photo)
  } finally {
    // Safari keeps the memory of a canvas until it is resized.
    canvas.width = canvas.height = 0
  }
}

const scaleFor = (width: number, height: number) =>
  longestSide / Math.max(width, height)

export async function photoImage(file: File) {
  const image = await createImageBitmap(file).catch(() => {
    throw new BillProblem(failures.unreadable_bill.message)
  })
  try {
    const scale = Math.min(1, scaleFor(image.width, image.height))
    const width = Math.round(image.width * scale)
    const height = Math.round(image.height * scale)
    return await toJpeg(width, height, (canvas) => {
      canvas.getContext('2d')!.drawImage(image, 0, 0, width, height)
    })
  } finally {
    image.close()
  }
}

/** Turns each page of a scanned PDF into an image. */
export async function pageImages(pdf: PDFDocumentProxy, signal: AbortSignal) {
  const images: string[] = []
  for (let number = 1; number <= pdf.numPages; number++) {
    signal.throwIfAborted()
    const page = await pdf.getPage(number)
    const { width, height } = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: scaleFor(width, height) })
    images.push(
      await toJpeg(viewport.width, viewport.height, async (canvas) => {
        await page.render({ canvas, viewport }).promise
      }),
    )
    page.cleanup()
  }
  return images
}
