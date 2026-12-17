import { useId, useState } from 'react'
import GoogleMaps from './GoogleMaps'
import { mapsKey } from './key'
import { useSuggestions } from './useSuggestions'

type Props = { value: string; onChange: (value: string) => void }

/** An address field. It suggests addresses when Google Maps is available. */
export default function AddressField(props: Props) {
  return mapsKey ? (
    <GoogleMaps>
      <Suggesting {...props} />
    </GoogleMaps>
  ) : (
    <div className="field">
      <label htmlFor="address">Home address</label>
      <input
        {...field}
        value={props.value}
        onChange={(event) => props.onChange(event.currentTarget.value)}
      />
    </div>
  )
}

const field = {
  id: 'address',
  name: 'address',
  autoComplete: 'street-address',
  required: true,
  minLength: 8,
  maxLength: 200,
}

/** The combobox pattern from w3.org/WAI/ARIA/apg/patterns/combobox. */
function Suggesting({ value, onChange }: Props) {
  const listId = useId()
  // Searches only for what the person types, not for an address already there.
  const [typed, setTyped] = useState('')
  const [active, setActive] = useState(-1)
  const { list, endSession } = useSuggestions(typed)
  const open = list.length > 0

  function close() {
    setTyped('')
    setActive(-1)
  }
  function choose(address: string) {
    onChange(address)
    endSession()
    close()
  }
  return (
    <div className="field suggesting">
      <label htmlFor="address">Home address</label>
      <input
        {...field}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={active < 0 ? undefined : listId + active}
        value={value}
        onChange={(event) => {
          const text = event.currentTarget.value
          onChange(text)
          setTyped(text)
          setActive(-1)
        }}
        onBlur={close}
        onKeyDown={(event) => {
          if (!open || event.nativeEvent.isComposing) return
          const last = list.length - 1
          if (event.key === 'ArrowDown')
            setActive(active >= last ? 0 : active + 1)
          else if (event.key === 'ArrowUp')
            setActive(active <= 0 ? last : active - 1)
          else if (event.key === 'Enter' && active >= 0) choose(list[active]!)
          else if (event.key === 'Escape') close()
          else return
          event.preventDefault()
        }}
      />
      <div className="suggestions" hidden={!open}>
        <ul id={listId} role="listbox" aria-label="Suggested addresses">
          {list.map((address, i) => (
            <li
              key={address}
              id={listId + i}
              role="option"
              aria-selected={i === active}
              // Keeps the focus in the field, so the list stays open.
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => choose(address)}
            >
              {address}
            </li>
          ))}
        </ul>
        <p translate="no">Google Maps</p>
      </div>
      <p role="status" className="hidden">
        {open
          ? `${list.length} suggested ${list.length === 1 ? 'address' : 'addresses'}`
          : ''}
      </p>
    </div>
  )
}
