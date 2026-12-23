import { useQuery } from '@tanstack/react-query'
import { generatePath } from 'react-router'
import {
  billMonth,
  billReading,
  type BillReading,
} from '../../shared/contracts/bill'
import { parseRequest } from '../../shared/contracts/error'
import {
  homeBillPath,
  homeList,
  isGoogleEstimate,
  homePath,
  homeUpdate,
  homesPath,
  savedHome,
  type HomeUpdate,
  type SavedHome,
} from '../../shared/contracts/home'
import { api, AppError } from '../api'
import type { Draft } from '../draft/draft'
import { samePlace } from './samePlace'
import { useSession } from './useSession'

export const homesKey = (accountId: string | undefined) => ['homes', accountId]

/** The homes saved to the signed-in account. */
export function useHomes(enabled = true) {
  const { account } = useSession()
  return useQuery({
    queryKey: homesKey(account?.id),
    queryFn: ({ signal }) => api.request(homesPath, homeList, { signal }),
    enabled: enabled && Boolean(account),
  })
}

const putHome = (id: string, body: HomeUpdate) =>
  api.request(generatePath(homePath, { id }), savedHome, {
    method: 'PUT',
    body: parseRequest(homeUpdate, body),
  })

const putBill = (id: string, bill: BillReading) =>
  api.request(
    generatePath(homeBillPath, { id, month: billMonth(bill) }),
    savedHome,
    { method: 'PUT', body: parseRequest(billReading, bill) },
  )

/** Adds a bill to the saved home it belongs to, if there is one. */
export async function addToSavedHome(bill: BillReading, signal: AbortSignal) {
  const { address } = bill
  if (!address) return undefined
  const homes = await api.request(homesPath, homeList, { signal })
  const home = homes.find((saved) => samePlace(saved.address, address))
  return home && putBill(home.id, bill)
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

const detailsOf = ({ address, placeId, answers }: SavedHome) => ({
  address,
  placeId,
  answers,
})

async function saveOnce(draft: Draft, bill: BillReading, address: string) {
  const { homeId, saved, hasPanels, panelEstimate, approval, habits } = draft
  const details = {
    address,
    placeId: draft.placeId ?? undefined,
    answers: {
      hasPanels,
      panelEstimate: isGoogleEstimate(panelEstimate) ? null : panelEstimate,
      approval,
      habits,
    },
  }
  let home: SavedHome | undefined
  if (!saved) {
    // This home can already be in the account, from another device or tab.
    const homes = await api.request(homesPath, homeList)
    home =
      homes.find(({ id }) => id === homeId) ??
      homes.find((each) => samePlace(each.address, address))
  }
  if (!home || !same(detailsOf(home), details))
    home = await putHome(home?.id ?? homeId, {
      revision: home?.revision ?? saved?.revision ?? 0,
      ...details,
    })
  return home.bills.some((each) => same(each, bill))
    ? home
    : putBill(home.id, bill)
}

/** Saves a finished draft and its bill to the signed-in account. */
export async function saveDraftHome(draft: Draft): Promise<SavedHome> {
  const { bill, address } = draft
  if (!bill || !address) throw new AppError('unexpected')
  for (let attempt = 1; ; attempt++)
    try {
      return await saveOnce(draft, bill, address)
    } catch (error) {
      // Two tabs can sign in together. The second one finds the first's home.
      const raced =
        error instanceof AppError && error.code === 'changed_elsewhere'
      if (!raced || draft.saved || attempt === 3) throw error
    }
}

export const readHome = (id: string) =>
  api.request(generatePath(homePath, { id }), savedHome)
