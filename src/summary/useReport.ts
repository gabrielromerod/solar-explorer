import { userMessage } from '../api'
import { useMemo } from 'react'
import type { BillReading } from '../../shared/contracts/bill'
import { analyze } from '../../shared/insights/analyze'
import { answersOf, hasSolar } from '../draft/draft'
import { useDraft } from '../draft/useDraft'
import { useHomes } from '../homes/savedHomes'
import { useHomeCenter, useProduction, useRoof } from '../homes/useProduction'

/** Bills saved for this home before the one on the screen. */
function useEarlierBills(homeId: string, bill: BillReading | null) {
  const { data: homes } = useHomes(Boolean(bill))
  return useMemo(
    () =>
      bill
        ? (homes?.find(({ id }) => id === homeId)?.bills ?? []).filter(
            ({ endsOn }) => endsOn < bill.endsOn,
          )
        : [],
    [homes, homeId, bill],
  )
}

/** Runs the same rules as the server, so an edited answer shows at once. */
export function useReport() {
  const [draft] = useDraft()
  const sample = draft.sample?.roof
  const { center, finding } = useHomeCenter(draft)
  // Homes without panels skip the roof step, so the roof is checked here.
  const { check, planes } = useRoof(center, draft.roof === null)
  const solar = useProduction(
    center,
    planes,
    draft.roof !== null || check.isError,
  )
  const earlierBills = useEarlierBills(
    draft.homeId,
    draft.sample ? null : draft.bill,
  )
  const answers = answersOf(draft)
  const production = sample?.production ?? solar.data
  const insights = draft.bill
    ? analyze({
        bill: draft.bill,
        earlierBills,
        answers,
        production,
        planes: planes ?? undefined,
      })
    : []
  return {
    draft,
    bill: draft.bill,
    answers,
    solar: hasSolar(draft),
    earlierBills,
    center: sample?.center ?? center,
    production,
    planes: planes ?? undefined,
    insights,
    /** Why there is no solar estimate, if there isn't one. */
    waiting: finding || check.isFetching || solar.isFetching,
    problem: solar.error ? userMessage(solar.error) : undefined,
    retry: () => void solar.refetch(),
    find: (id: (typeof insights)[number]['id']) =>
      insights.find((each) => each.id === id),
  }
}
