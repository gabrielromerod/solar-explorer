import { useSyncExternalStore } from 'react'

declare global {
  interface Window {
    /** developers.google.com/maps/documentation/javascript/events#auth-errors */
    gm_authFailure?: () => void
  }
}

let refused = false
const listeners = new Set<() => void>()
window.gm_authFailure = () => {
  refused = true
  listeners.forEach((tell) => tell())
}
function subscribe(tell: () => void) {
  listeners.add(tell)
  return () => void listeners.delete(tell)
}

/** Whether Google refused the key, which lasts until the page reloads. */
export const useRefused = () => useSyncExternalStore(subscribe, () => refused)
