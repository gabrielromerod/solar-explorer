import { Component, type ReactNode } from 'react'
import Screen from './Screen'

/** Offers a reload when a page fails, instead of leaving it blank. */
export default class Recover extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <Screen
        title="This page didn’t open"
        intro="Your answers are safe. Check your connection and load it again."
      >
        <div className="actions">
          <button
            type="button"
            className="action"
            onClick={() => location.reload()}
          >
            Load it again
          </button>
        </div>
      </Screen>
    )
  }
}
