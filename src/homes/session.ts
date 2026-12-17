import { z } from 'zod'
import { authPaths } from '../../shared/routes'
import { sessionAnswer, sessionPath } from '../../shared/contracts/account'
import { api } from '../api'

/** The signed-in person, or null for a guest. */
export const session = (signal?: AbortSignal) =>
  api.request(sessionPath, sessionAnswer, { signal })

export const sessionChannel = 'solar-explorer-session'
export async function signOut() {
  await api.request(authPaths.signOut, z.unknown(), { body: {} })
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(sessionChannel)
    channel.postMessage('signed-out')
    channel.close()
  }
}
