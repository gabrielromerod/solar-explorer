import { useId, useRef, type ReactNode } from 'react'
import type { Insight, Source } from '../../shared/contracts/analysis'
import { between, noteText, wordsFor } from '../../shared/insights/wording'

/** A button that opens the math and the sources behind a result. */
export function Evidence({
  about,
  title = 'How we got this',
  children,
}: {
  /** What it explains, for people who can't see the page around it. */
  about: string
  title?: string
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  return (
    <>
      <button
        type="button"
        className="link"
        aria-label={'How we got this: ' + about}
        onClick={() => dialog.current?.showModal()}
      >
        How we got this
      </button>
      <dialog ref={dialog} aria-labelledby={id}>
        <h2 id={id}>{title}</h2>
        {children}
        <form method="dialog">
          <button className="action">Close</button>
        </form>
      </dialog>
    </>
  )
}

const day = (date: string) =>
  new Date(date).toLocaleDateString('en-US', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  })

export const Sources = ({ sources }: { sources: readonly Source[] }) => (
  <p className="hint">
    Sources:{' '}
    {sources.map(({ label, url, effectiveDate, checkedDate }, i) => (
      <span key={label}>
        {i > 0 && ', '}
        <a href={url} target="_blank" rel="noreferrer">
          {label}
        </a>{' '}
        (
        {effectiveDate
          ? 'from ' + day(effectiveDate)
          : 'checked ' + day(checkedDate)}
        )
      </span>
    ))}
    .
  </p>
)

/** The formula, the assumptions and the sources of one insight. */
export function Proof({ insight }: { insight: Insight }) {
  return (
    <>
      <ul>
        {wordsFor(insight).how.map((line) => (
          <li key={line}>{line}</li>
        ))}
        {insight.notes?.map((note) => (
          <li key={note}>{noteText[note]}</li>
        ))}
      </ul>
      <Sources sources={insight.sources} />
    </>
  )
}

/** One insight in a sentence, with its proof one tap away. */
export function InsightText({ insight }: { insight: Insight }) {
  const { title, text } = wordsFor(insight)
  return (
    <p>
      {text}{' '}
      {insight.notes?.includes('nem2-assumed') && (
        <strong>Assuming NEM 2. </strong>
      )}
      <Evidence about={title}>
        <Proof insight={insight} />
      </Evidence>
    </p>
  )
}

/** Things to do, each with a price tag for what it saves in a month. */
export function Savings({ items }: { items: Insight[] }) {
  return (
    <ul className="savings" role="list">
      {items.map((insight) => {
        const { title, text } = wordsFor(insight)
        return (
          <li key={insight.id}>
            <span>
              <strong>{title}</strong>
              <Evidence about={title} title={title}>
                <p>{text}</p>
                <h3>How we got this</h3>
                <Proof insight={insight} />
              </Evidence>
            </span>
            <b className="tag">
              <span className="hidden">Saves </span>
              {between(insight.range!).replace('about ', '')}
              <span className="hidden"> a month</span>
            </b>
          </li>
        )
      })}
    </ul>
  )
}
