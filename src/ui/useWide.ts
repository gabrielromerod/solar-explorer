import { useSyncExternalStore } from 'react'

/** The same width where the styles put the house beside the page. */
const wide = window.matchMedia('(width >= 60rem)')

const subscribe = (changed: () => void) => {
  wide.addEventListener('change', changed)
  return () => wide.removeEventListener('change', changed)
}

/** Whether there is room for two columns. */
export const useWide = () => useSyncExternalStore(subscribe, () => wide.matches)
