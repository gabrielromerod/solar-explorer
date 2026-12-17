import { createElement, lazy, useState, type ComponentType } from 'react'

/**
 * A page in its own file. Once the file is here, the page opens at once. React
 * would otherwise show the loading screen for a moment the first time.
 */
export function loadedPage(load: () => Promise<ComponentType>) {
  let ready: ComponentType | undefined
  const fetchPage = async () => {
    ready = await load()
    return { default: ready }
  }
  const Waiting = lazy(fetchPage)
  function Page() {
    // Chosen once, so a page never restarts while someone is using it.
    const [Chosen] = useState<ComponentType>(() => ready ?? Waiting)
    return createElement(Chosen)
  }
  return Object.assign(Page, {
    preload: () => void fetchPage().catch(() => {}),
  })
}
