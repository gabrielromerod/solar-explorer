import { useQuery } from '@tanstack/react-query'
import {
  addressPath,
  addressResult,
  type Position,
} from '../../shared/contracts/home'
import { production, productionPath } from '../../shared/contracts/production'
import { planning } from '../../shared/rates/assumptions'
import { api } from '../api'
import type { Draft } from '../draft/draft'

/** Each lookup uses one of the visitor's tries, so an answer is kept. */
export const kept = { staleTime: Infinity, gcTime: Infinity, retry: false }

/**
 * Where the home is. A saved home has only its place ID, and a location
 * expires, so either one is looked up again. Null means there is no map.
 */
export function useHomeCenter({ address, placeId, center }: Draft) {
  const find = useQuery({
    ...kept,
    queryKey: ['address', address],
    queryFn: ({ signal }) =>
      api.request(addressPath, addressResult, { body: { address }, signal }),
    enabled: center === null && placeId !== null,
  })
  return {
    center: center ?? find.data?.center ?? null,
    finding: find.isFetching,
  }
}

/** What 1 kW of panels makes there, so changing the count asks nothing. */
export const useProduction = (center: Position | null, enabled = true) =>
  useQuery({
    ...kept,
    queryKey: ['production', center],
    queryFn: ({ signal }) =>
      api.request(productionPath, production, {
        body: { center, kilowatts: 1, ...planning.usualRoof },
        signal,
      }),
    enabled: enabled && center !== null,
  })
