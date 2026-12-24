export const pdfSizeError = 'Upload a PDF under 1 MB.'
export type BillFile = { name: string; file: File; pages?: number }

export async function inspectBill(file: File): Promise<BillFile | string> {
  if (!file.size) return 'This file is empty. Choose another copy.'
  if (['image/jpeg', 'image/png'].includes(file.type))
    return { file, name: file.name }
  if (file.type !== 'application/pdf') return 'Choose a PDF, JPG or PNG.'
  if (file.size >= 1000000) return pdfSizeError
  try {
    const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist')
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    GlobalWorkerOptions.workerSrc = worker.default
    const task = getDocument({ data: await file.arrayBuffer() })
    try {
      const { numPages } = await task.promise
      if (numPages > 10) return 'Choose a PDF with 10 pages or fewer.'
      return { name: file.name, file, pages: numPages }
    } finally {
      await task.destroy()
    }
  } catch (error) {
    return error instanceof Error && error.name === 'PasswordException'
      ? 'Choose an unlocked PDF.'
      : 'Couldn’t read this PDF. Try another copy.'
  }
}
