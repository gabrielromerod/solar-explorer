import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import {
  addressPath,
  addressRequest,
  addressResult,
  type Position,
} from '../../shared/contracts/home'
import {
  production,
  productionPath,
  productionRequest,
  type RoofPlane,
} from '../../shared/contracts/production'
import { roofPath, roofRequest, roofResult } from '../../shared/contracts/roof'
import { assumedPlanes } from '../../shared/insights/solar'
import { parseRequest } from '../../shared/contracts/error'
import { api } from '../api'
import type { Draft } from '../draft/draft'
import { useDraft } from '../draft/useDraft'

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
      api.request(addressPath, addressResult, {
        body: parseRequest(addressRequest, { address }),
        signal,
      }),
    enabled: center === null && placeId !== null,
  })
  return {
    center: center ?? find.data?.center ?? null,
    finding: find.isFetching,
  }
}

/**
 * Looks at the roof with Google once and keeps its shape in the draft. The
 * answer is null when Google has none or we couldn't ask.
 */
export function useRoof(center: Position | null, enabled = true) {
  const [{ roof }, dispatch] = useDraft()
  const check = useQuery({
    ...kept,
    queryKey: ['roof', center],
    queryFn: ({ signal }) =>
      api.request(roofPath, roofResult, {
        body: parseRequest(roofRequest, { center }),
        signal,
      }),
    enabled: enabled && center !== null,
  })
  const { data } = check
  const missing = roof === null && data !== undefined
  useEffect(() => {
    if (missing)
      dispatch({
        type: 'planes',
        planes: ('planes' in data && data.planes) || null,
      })
  }, [missing, data, dispatch])
  return { check, planes: roof?.planes ?? null }
}

/** What 1 kW of panels makes there, so changing the count asks nothing. */
export const useProduction = (
  center: Position | null,
  planes: RoofPlane[] | null,
  enabled = true,
) =>
  useQuery({
    ...kept,
    queryKey: ['production', center, planes],
    queryFn: ({ signal }) =>
      api.request(productionPath, production, {
        body: parseRequest(productionRequest, {
          center,
          kilowatts: 1,
          planes: planes ?? assumedPlanes,
        }),
        signal,
      }),
    enabled: enabled && center !== null,
  })
