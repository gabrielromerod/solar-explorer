import Icon from './Icon'
import { useEffect, useRef, useState } from 'react'
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = worker

export default function PdfPreview({ url }: { url: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [message, setMessage] = useState('Opening PDF…')
  const [page, setPage] = useState(1)
  const [count, setCount] = useState(0)
  useEffect(() => {
    const task = getDocument({ url })
    let active = true
    async function draw() {
      const pdf = await task.promise
      if (!active) return
      if (pdf.numPages > 10) {
        setMessage('Choose a PDF with 10 pages or fewer.')
        return
      }
      const sheet = await pdf.getPage(page)
      const target = canvas.current
      if (!active || !target) return
      const { width, height } = sheet.getViewport({ scale: 1 })
      const viewport = sheet.getViewport({
        scale: 1600 / Math.max(width, height),
      })
      target.width = viewport.width
      target.height = viewport.height
      await sheet.render({ canvas: target, viewport }).promise
      if (active) {
        setCount(pdf.numPages)
        setMessage('')
      }
    }
    draw().catch(() => {
      if (active)
        setMessage('Couldn’t open this PDF. Try an unlocked copy or a photo.')
    })
    return () => {
      active = false
      void task.destroy()
    }
  }, [url, page])
  function changePage(next: number) {
    setMessage('Opening page…')
    setPage(next)
  }
  return (
    <>
      {message && <p role="status">{message}</p>}
      <canvas
        ref={canvas}
        hidden={!!message}
        aria-label={`Bill page ${page}`}
      />
      {count > 1 && (
        <div className="pdfPages">
          <button
            aria-label="Previous page"
            title="Previous page"
            disabled={page === 1}
            onClick={() => changePage(page - 1)}
          >
            <Icon type="back" />
          </button>
          <span aria-live="polite">
            {page} / {count}
          </span>
          <button
            aria-label="Next page"
            title="Next page"
            disabled={page === count}
            onClick={() => changePage(page + 1)}
          >
            <Icon type="forward" />
          </button>
        </div>
      )}
    </>
  )
}
