import { useId, useRef, useState } from 'react'
const size = 5
type Props<T> = {
  label: string
  value: T
  options: T[]
  select: (value: T) => void
  display?: (option: T) => string
  searchable?: boolean
  errorId?: string
}

export default function PagedPicker<T extends string | number>({
  label,
  value,
  options,
  select,
  display = String,
  searchable = false,
  errorId,
}: Props<T>) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const results = options.filter((option) =>
    display(option).toLowerCase().includes(query.trim().toLowerCase()),
  )
  const pages = Math.ceil(results.length / size)
  const start = page * size
  const rows = results.slice(start, start + size)
  const canSearch = searchable && options.length > size
  function changePage(delta: number) {
    const next = page + delta
    if (next < 0 || next >= pages) return
    setPage(next)
  }
  function close() {
    popup.current?.hidePopover()
    trigger.current?.focus({ preventScroll: true })
  }
  function focusRow(index: number) {
    const buttons =
      popup.current?.querySelectorAll<HTMLButtonElement>('[aria-pressed]')
    buttons?.[index]?.focus()
  }
  if (!('popover' in HTMLElement.prototype))
    return (
      <label>
        {label}
        <select
          value={value}
          aria-invalid={!!errorId}
          aria-describedby={errorId}
          onChange={(e) => select(options[e.target.selectedIndex]!)}
        >
          {options.map((option) => (
            <option key={option} value={option}>
              {display(option)}
            </option>
          ))}
        </select>
      </label>
    )
  return (
    <div className="picker">
      <span id={id + '-label'}>{label}</span>
      <button
        type="button"
        ref={trigger}
        className="pickerTrigger"
        aria-labelledby={id + '-label ' + id + '-value'}
        aria-invalid={!!errorId}
        aria-describedby={errorId}
        popoverTarget={id}
        onKeyDown={(e) => {
          if (
            popup.current?.matches(':popover-open') &&
            ['ArrowRight', 'ArrowLeft'].includes(e.key)
          ) {
            e.preventDefault()
            changePage(e.key === 'ArrowRight' ? 1 : -1)
            return
          }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            popup.current?.showPopover({ source: e.currentTarget })
          }
        }}
      >
        <span id={id + '-value'}>{display(value)}</span>
        <span aria-hidden="true">⌄</span>
      </button>
      <div
        className="pickerPopup"
        id={id}
        ref={popup}
        popover="auto"
        role="group"
        aria-label={label + ' options'}
        onBeforeToggle={(e) => {
          if (e.newState === 'open') {
            setQuery('')
            setPage(Math.max(0, Math.floor(options.indexOf(value) / size)))
          }
        }}
        onToggle={(e) => {
          if (e.newState === 'open') {
            const target = popup.current?.querySelector<HTMLElement>(
              'input, [aria-pressed=true]',
            )
            if (target) target.focus({ preventScroll: true })
            else focusRow(0)
          }
        }}
        onKeyDown={(e) => {
          const input = e.target instanceof HTMLInputElement
          if (input && e.key === 'Enter' && rows.length) {
            e.preventDefault()
            select(rows[0]!)
            close()
            return
          }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            const direction = e.key === 'ArrowDown' ? 1 : -1
            const row = Number((e.target as HTMLElement).dataset.row)
            const index = Number.isInteger(row)
              ? row + direction
              : direction === 1
                ? 0
                : rows.length - 1
            if (index >= 0 && index < rows.length) focusRow(index)
            else if (
              input === false &&
              page + direction >= 0 &&
              page + direction < pages
            ) {
              changePage(direction)
              requestAnimationFrame(() =>
                focusRow(direction === 1 ? 0 : size - 1),
              )
            }
          } else if (
            ((!input || !query) &&
              ['ArrowRight', 'ArrowLeft'].includes(e.key)) ||
            ['PageDown', 'PageUp'].includes(e.key)
          ) {
            e.preventDefault()
            const direction =
              e.key === 'ArrowRight' || e.key === 'PageDown' ? 1 : -1
            changePage(direction)
            if (!input || !query) requestAnimationFrame(() => focusRow(0))
          }
        }}
      >
        {canSearch && (
          <input
            type="search"
            aria-label={'Search ' + label.toLowerCase()}
            placeholder={'Search ' + label.toLowerCase()}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setPage(0)
            }}
          />
        )}
        <div className="pickerRows" key={page}>
          {rows.map((option, i) => (
            <button
              key={option}
              data-row={i}
              type="button"
              aria-pressed={option === value}
              onClick={() => {
                select(option)
                close()
              }}
            >
              {display(option)}
              {option === value && <span aria-hidden="true">✓</span>}
            </button>
          ))}
          {!rows.length && <p role="status">No matches. Try another name.</p>}
        </div>
        {pages > 1 && (
          <div className="pickerPages">
            <button
              type="button"
              aria-label={'Previous ' + label.toLowerCase() + ' options'}
              aria-disabled={!page}
              onClick={() => changePage(-1)}
            >
              ←
            </button>
            <span role="status">
              {page + 1} / {pages}
            </span>
            <button
              type="button"
              aria-label={'Next ' + label.toLowerCase() + ' options'}
              aria-disabled={page + 1 >= pages}
              onClick={() => changePage(1)}
            >
              →
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
