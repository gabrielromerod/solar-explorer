import { useId, useRef, type ReactNode } from 'react'
import type { Insight } from '../../shared/contracts/analysis'
import { dollars, noteText, wordsFor } from '../../shared/insights/wording'
import Icon from '../ui/Icon'

type DialogProps = {
  title: string
  children: ReactNode
  /** What the button that opens it says. */
  button: ReactNode
  className?: string
}

function Dialog({ title, button, className, children }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => dialog.current?.showModal()}
      >
        {button}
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

/** A button that opens the math and the sources behind a result. */
export function Evidence({
  name = 'How we got this',
  children,
}: {
  name?: string
  children: ReactNode
}) {
  return (
    <Dialog title={name} button={name} className="link">
      {children}
    </Dialog>
  )
}

const day = (date: string) =>
  new Date(date).toLocaleDateString('en-US', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  })

/** The formula, the assumptions and the sources of one insight. */
export function Proof({ insight }: { insight: Insight }) {
  const { how } = wordsFor(insight)
  return (
    <>
      <ul>
        {how.map((line) => (
          <li key={line}>{line}</li>
        ))}
        {insight.notes?.map((note) => (
          <li key={note}>{noteText[note]}</li>
        ))}
      </ul>
      <p className="hint">
        {insight.estimated ? 'Estimated. ' : ''}Sources:{' '}
        {insight.sources.map(
          ({ label, url, effectiveDate, checkedDate }, i) => (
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
          ),
        )}
        .
      </p>
    </>
  )
}

/** The number to show beside an insight, if it has one. */
function tagOf({ values }: Insight) {
  if (values.saving !== undefined) return dollars(values.saving)
  return undefined
}

/** Insights as rows. Each one opens its math and sources. */
export function InsightList({ items }: { items: Insight[] }) {
  return (
    <ul className="insights" role="list">
      {items.map((insight) => {
        const { title, text } = wordsFor(insight)
        const tag = tagOf(insight)
        return (
          <li key={insight.id}>
            <Dialog
              title={title}
              button={
                <>
                  <span>
                    <strong>{title}</strong>
                    <small>{text}</small>
                    {insight.notes?.includes('nem2-assumed') && (
                      <em>Assuming NEM 2</em>
                    )}
                  </span>
                  {tag && (
                    <b className="tag">
                      <span className="hidden">Save about </span>
                      {tag}
                      <span className="hidden"> a month</span>
                    </b>
                  )}
                  <Icon name="next" />
                </>
              }
            >
              <p>{text}</p>
              <h3>How we got this</h3>
              <Proof insight={insight} />
            </Dialog>
          </li>
        )
      })}
    </ul>
  )
}
