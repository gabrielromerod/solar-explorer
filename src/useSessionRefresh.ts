import { useEffect, useEffectEvent } from 'react'
import { session, sessionChannel } from './session'
import type { Profile } from '../shared/contracts/profile'

export function useSessionRefresh(onChange: (profile: Profile | null) => void) {
  const apply = useEffectEvent(onChange)
  useEffect(() => {
    let request: AbortController | undefined
    const channel =
      typeof BroadcastChannel === 'undefined'
        ? null
        : new BroadcastChannel(sessionChannel)
    async function refresh() {
      request?.abort()
      const controller = new AbortController()
      request = controller
      try {
        const active = await session(controller.signal)
        if (!controller.signal.aborted) apply(active)
      } catch {
        // A network failure does not establish that the session ended.
      }
    }
    refresh()
    channel?.addEventListener('message', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      request?.abort()
      channel?.close()
      window.removeEventListener('focus', refresh)
    }
  }, [])
}
