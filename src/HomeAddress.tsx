import { useEffect, useId, useState, useLayoutEffect, useRef } from 'react'
import {
  suggestPath,
  suggestRequest,
  suggestResponse,
  fullAddress,
} from '../shared/contracts/solar'
export default function HomeAddress({
  value,
  onChange,
  invalid = false,
}: {
  value: string
  onChange: (address: string) => void
  invalid?: boolean
}) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<string[]>([])
  const [active, setActive] = useState(-1)
  const [message, setMessage] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const visible = !!(items.length || message)
  useLayoutEffect(() => {
    const input = inputRef.current
    const popup = popupRef.current
    if (!visible || !input || !popup) return
    const viewport = window.visualViewport
    const place = () => {
      const rect = input.getBoundingClientRect()
      const top = viewport?.offsetTop ?? 0
      const bottom = top + (viewport?.height ?? window.innerHeight)
      const below = bottom - rect.bottom
      const above = rect.top - top
      const up = above > below && below < popup.scrollHeight + 16
      Object.assign(popup.style, {
        left: rect.left + 'px',
        width: rect.width + 'px',
        top: (up ? rect.top : rect.bottom) + 'px',
        transform: up ? 'translateY(-100%)' : 'none',
        maxHeight:
          'max(0px, calc(' +
          Math.max(0, up ? above : below) +
          'px - var(--space-3)))',
      })
    }
    popup.showPopover?.()
    place()
    const observer = new ResizeObserver(place)
    observer.observe(input)
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    viewport?.addEventListener('resize', place)
    viewport?.addEventListener('scroll', place)
    return () => {
      popup.hidePopover?.()
      observer.disconnect()
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
      viewport?.removeEventListener('resize', place)
      viewport?.removeEventListener('scroll', place)
    }
  }, [visible, items, message])
  useLayoutEffect(() => {
    const popup = popupRef.current
    const option = popup?.querySelector<HTMLElement>('[aria-selected=true]')
    if (!popup || !option) return
    const top = option.offsetTop
    const bottom = top + option.offsetHeight
    if (top < popup.scrollTop) popup.scrollTop = top
    else if (bottom > popup.scrollTop + popup.clientHeight)
      popup.scrollTop = bottom - popup.clientHeight
  }, [active])
  function close() {
    setQuery('')
    setItems([])
    setActive(-1)
    setMessage('')
  }
  function choose(address: string) {
    close()
    onChange(address)
  }
  useEffect(() => {
    const input = suggestRequest.safeParse({ query })
    if (!input.success || fullAddress.safeParse(query).success) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setMessage('Looking for addresses…')
      try {
        const response = await fetch(suggestPath, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input.data),
          signal: controller.signal,
        })
        if (!response.ok) throw Error()
        const { addresses } = suggestResponse.parse(await response.json())
        if (controller.signal.aborted) return
        setItems(addresses)
        setMessage(
          addresses.length
            ? ''
            : 'No match yet. Add your city or enter the full address.',
        )
      } catch {
        if (!controller.signal.aborted)
          setMessage(
            'Suggestions unavailable. Enter the full address with ZIP.',
          )
      }
    }, 350)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query])
  return (
    <div className="homeAddress">
      <label htmlFor={id}>Full home address</label>
      <input
        ref={inputRef}
        id={id}
        name="answer"
        role="combobox"
        aria-autocomplete="list"
        autoComplete="off"
        aria-invalid={invalid}
        aria-expanded={!!items.length}
        aria-controls={id + '-list'}
        aria-activedescendant={active >= 0 ? id + '-' + active : undefined}
        aria-describedby={id + '-help'}
        required
        maxLength={200}
        placeholder="123 Main St, Irvine, CA 92618"
        value={value}
        onBlur={close}
        onChange={(e) => {
          close()
          onChange(e.target.value)
          setQuery(e.target.value)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            close()
            return
          }
          if (!items.length) return
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setActive(
              e.key === 'ArrowDown'
                ? (active + 1) % items.length
                : active <= 0
                  ? items.length - 1
                  : active - 1,
            )
          } else if (e.key === 'Enter' && items[active]) {
            e.preventDefault()
            choose(items[active])
          }
        }}
      />
      <div
        className="addressPopup"
        ref={popupRef}
        popover="manual"
        hidden={!visible}
        onMouseDown={(e) => e.preventDefault()}
      >
        <small role="status" hidden={!message}>
          {message}
        </small>
        <ul
          role="listbox"
          aria-label="Suggested addresses"
          id={id + '-list'}
          hidden={!items.length}
        >
          {items.map((address, i) => (
            <li
              key={address}
              id={id + '-' + i}
              role="option"
              aria-selected={active === i}
              onClick={() => choose(address)}
            >
              {address}
            </li>
          ))}
        </ul>
      </div>
      <small id={id + '-help'}>Street, city, state and ZIP code.</small>
    </div>
  )
}
