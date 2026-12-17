import { useMemo } from 'react'
import type { BillReading } from '../../shared/contracts/bill'
import { analyze } from '../../shared/insights/analyze'
import { answersOf, hasSolar } from '../draft/draft'
import { useDraft } from '../draft/useDraft'
import { useHomes } from '../homes/savedHomes'
import { useHomeCenter, useProduction } from '../homes/useProduction'

/** Bills saved for this home before the one on the screen. */
function useEarlierBills(homeId: string, bill: BillReading | null) {
  const { data: homes } = useHomes()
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
  const { center, finding } = useHomeCenter(draft)
  const solar = useProduction(center)
  const earlierBills = useEarlierBills(draft.homeId, draft.bill)
  const answers = answersOf(draft)
  const production = solar.data
  const insights = draft.bill
    ? analyze({ bill: draft.bill, earlierBills, answers, production })
    : []
  return {
    draft,
    bill: draft.bill,
    answers,
    solar: hasSolar(draft),
    earlierBills,
    center,
    production,
    insights,
    /** Why there is no solar estimate, if there isn't one. */
    waiting: finding || solar.isFetching,
    problem: solar.error?.message,
    retry: () => void solar.refetch(),
    find: (id: (typeof insights)[number]['id']) =>
      insights.find((each) => each.id === id),
  }
}
