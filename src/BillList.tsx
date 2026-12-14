import {
  type CSSProperties,
  lazy,
  Suspense,
  useState,
  useEffect,
  useRef,
} from 'react'
import type { BillFile } from './billFiles'
import Icon from './Icon'
const PdfPreview = lazy(() => import('./PdfPreview.tsx'))
const filesPerPage = 5
export default function BillList({
  files,
  checking,
  remove,
}: {
  files: BillFile[]
  checking: boolean
  remove: (item: BillFile) => void
}) {
  const viewer = useRef<HTMLDialogElement>(null)
  const [preview, setPreview] = useState<{ file: File; url: string }>()
  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview.url)
  }, [preview])
  const [page, setPage] = useState(1)
  const pageCount = Math.ceil(files.length / filesPerPage)
  const offset = (page - 1) * filesPerPage
  return (
    <>
      <div
        className="fileRows"
        data-paginated={pageCount > 1}
        style={{ '--rows-per-page': filesPerPage } as CSSProperties}
      >
        {files.slice(offset, offset + filesPerPage).map((item, index) => {
          const { file, name, pages } = item
          return (
            <div className="billRow" key={offset + index}>
              <span title={name}>{name}</span>
              {pages !== undefined && (
                <small>
                  {pages} {pages === 1 ? 'page' : 'pages'}
                </small>
              )}
              <button
                type="button"
                title="Preview"
                aria-label={'Preview ' + file.name}
                onClick={() => {
                  setPreview({ file, url: URL.createObjectURL(file) })
                  viewer.current?.showModal()
                }}
              >
                <Icon type="preview" />
              </button>
              <button
                title="Remove"
                disabled={checking}
                aria-label={`Remove ${name}`}
                onClick={() => {
                  if (page > 1 && offset === files.length - 1) setPage(page - 1)
                  remove(item)
                }}
              >
                <Icon type="remove" />
              </button>
            </div>
          )
        })}
      </div>
      <dialog
        className="billViewer"
        ref={viewer}
        aria-label={preview?.file.name}
        onClose={() => setPreview(undefined)}
      >
        <button
          className="closePreview"
          title="Close preview"
          aria-label="Close preview"
          onClick={() => viewer.current?.close()}
        >
          <Icon type="close" />
        </button>
        {preview &&
          (preview.file.type === 'application/pdf' ? (
            <Suspense fallback={<p role="status">Opening PDF…</p>}>
              <PdfPreview url={preview.url} />
            </Suspense>
          ) : (
            <img src={preview.url} alt={preview.file.name} />
          ))}
      </dialog>
      {pageCount > 1 && (
        <nav className="filePages" aria-label="Selected files">
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <span aria-live="polite">
            Page {page} of {pageCount}
          </span>
          <button
            disabled={page === pageCount}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </>
  )
}
