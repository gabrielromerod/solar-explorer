import { z } from 'zod'
import { authPaths } from '../../shared/routes'
import { profilePath, profileSchema } from '../../shared/contracts/profile'
import { api } from '../api'

/** The signed-in person, or null for a guest. */
export const session = (signal?: AbortSignal) =>
  api.request(profilePath, profileSchema.nullable(), { signal })

export const sessionChannel = 'solar-explorer-session'
export async function signOut() {
  await api.request(authPaths.signOut, z.unknown(), { body: {} })
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(sessionChannel)
    channel.postMessage('signed-out')
    channel.close()
  }
}
