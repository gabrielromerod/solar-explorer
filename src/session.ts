import { authPaths } from '../shared/routes.ts'
import {
  profilePath,
  profileSchema,
  profileUpdate,
  profileFailure,
  type Profile,
  type Preferences,
} from '../shared/contracts/profile'

export async function session(signal?: AbortSignal) {
  const res = await fetch(profilePath, { cache: 'no-store', signal })
  if (res.status === 401) return null
  if (!res.ok) throw Error('Can’t load your profile. Try again.')
  return profileSchema.nullable().parse(await res.json())
}

export async function saveProfile(profile: Profile, data: Preferences) {
  const input = profileUpdate.safeParse({
    owner: profile.owner,
    revision: profile.revision,
    data,
  })
  if (!input.success) throw Error('Check your details and try again.')
  const response = await fetch(profilePath, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input.data),
  })
  if (!response.ok) {
    const error = profileFailure.safeParse(
      await response.json().catch(() => null),
    )
    if (error.data?.code === 'conflict')
      throw Error(
        'Your profile changed in another tab. Reopen your profile to review it.',
      )
    if (error.data?.code === 'expired')
      throw Error('Your session ended. Sign in again.')
    throw Error('Couldn’t save. Check your connection and try again.')
  }
  return profileSchema.parse(await response.json())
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
