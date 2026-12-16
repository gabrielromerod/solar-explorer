import { authPaths } from '../../shared/routes'
import { profilePath, profileSchema } from '../../shared/contracts/profile'

export async function session(signal?: AbortSignal) {
  const res = await fetch(profilePath, { cache: 'no-store', signal })
  if (res.status === 401) return null
  if (!res.ok) throw Error('Can’t load your profile. Try again.')
  return profileSchema.nullable().parse(await res.json())
}

export const sessionChannel = 'solar-explorer-session'
export async function signOut() {
  const res = await fetch(authPaths.signOut, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  })
  if (!res.ok) throw Error('Couldn’t sign out. Try again.')
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(sessionChannel)
    channel.postMessage('signed-out')
    channel.close()
  }
}
