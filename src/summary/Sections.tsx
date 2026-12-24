import { useState, type ReactNode } from 'react'
import { useWide } from '../ui/useWide'

export type Section = { name: string; content: ReactNode }

/**
 * The parts of a report tab. Phones show one at a time, so nothing needs
 * scrolling. Wide screens keep the first one open beside one of the others.
 * Hidden parts stay on the page, so turning a tablet never closes a dialog.
 */
export default function Sections({
  sections,
  single,
}: {
  sections: Section[]
  /** Always shows one part, for a page with one narrow column. */
  single?: boolean
}) {
  const wide = useWide() && !single
  const [chosen, setChosen] = useState('')
  const choices = wide ? sections.slice(1) : sections
  const open = choices.find(({ name }) => name === chosen) ?? choices[0]
  return (
    <>
      {choices.length > 1 && (
        <div className="switcher" role="group" aria-label="Show">
          {choices.map(({ name }) => (
            <button
              key={name}
              type="button"
              aria-pressed={name === open?.name}
              onClick={() => setChosen(name)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      {sections.map(({ name, content }, i) => (
        <section key={name} hidden={name !== open?.name && !(wide && i === 0)}>
          {content}
        </section>
      ))}
    </>
  )
}
