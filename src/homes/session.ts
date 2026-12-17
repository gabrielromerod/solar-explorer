import { z } from 'zod'
import { authPaths } from '../../shared/routes'
import {
  accountPath,
  sessionAnswer,
  sessionPath,
} from '../../shared/contracts/account'
import { api } from '../api'

/** The signed-in person, or null for a guest. */
export const session = (signal?: AbortSignal) =>
  api.request(sessionPath, sessionAnswer, { signal })

export const sessionChannel = 'solar-explorer-session'
/** Tells the other tabs to check who is signed in. */
function announce() {
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(sessionChannel)
    channel.postMessage('signed-out')
    channel.close()
  }
}

export async function signOut() {
  await api.request(authPaths.signOut, z.unknown(), { body: {} })
  announce()
}

/** Deletes the account and everything saved to it. */
export async function deleteAccount() {
  await api.request(accountPath, z.undefined(), { method: 'DELETE' })
  announce()
}
