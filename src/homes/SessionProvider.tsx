import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Profile } from '../../shared/contracts/profile'
import { session, sessionChannel } from '../session'
import { SessionContext } from './useSession'

export function SessionProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let request: AbortController | undefined
    async function refresh() {
      request?.abort()
      const { signal } = (request = new AbortController())
      try {
        const active = await session(signal)
        if (signal.aborted) return
        setProfile(active)
        setFailed(false)
      } catch {
        // A lost connection doesn't mean the session ended, so keep the profile.
        if (!signal.aborted) setFailed(true)
      }
    }
    const channel = new BroadcastChannel(sessionChannel)
    void refresh()
    channel.addEventListener('message', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      request?.abort()
      channel.close()
      window.removeEventListener('focus', refresh)
    }
  }, [attempt])
  const retry = useCallback(() => {
    setFailed(false)
    setAttempt((count) => count + 1)
  }, [])
  const value = useMemo(
    () => ({ profile, failed, setProfile, retry }),
    [profile, failed, retry],
  )
  return <SessionContext value={value}>{children}</SessionContext>
}
