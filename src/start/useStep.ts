import { useNavigate, useSearchParams } from 'react-router'
import { routes } from '../../shared/routes'
import { reduceDraft, type DraftAction } from '../draft/draft'
import { nextStep, progress, type Step } from '../draft/steps'
import { useDraft } from '../draft/useDraft'

export const stepRoute: Record<Step, string> = {
  bill: routes.bill,
  address: routes.address,
  roof: routes.roof,
  solar: routes.solar,
  habits: routes.habits,
  summary: routes.today,
}
/** The state a signed-in person carries from their homes to the bill picker. */
export const addingBill = { adding: true }

const views = {
  today: routes.today,
  home: routes.yourHome,
  bill: routes.yourBill,
  solar: routes.yourSolar,
  upgrades: routes.upgrades,
} as const
export type SummaryView = keyof typeof views

/** Opens one step from the summary, and remembers which view to return to. */
export const editLink = (
  step: Exclude<Step, 'bill' | 'summary'>,
  view: SummaryView,
) => stepRoute[step] + '?edit=' + view

export function useStep(step: Step) {
  const [draft, dispatch] = useDraft()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const edit = params.get('edit')
  const view = edit && Object.hasOwn(views, edit) ? (edit as SummaryView) : null

  /** Saves the last answer of this step and opens the next incomplete one. */
  function finish(action: DraftAction) {
    const next = nextStep(reduceDraft(draft, action))
    dispatch(action)
    if (!view) void navigate(stepRoute[next])
    else if (next === 'summary') void navigate(views[view], { replace: true })
    else void navigate(stepRoute[next] + '?edit=' + view, { replace: true })
  }
  return {
    draft,
    dispatch,
    finish,
    editing: view !== null,
    progress: view ? undefined : progress(draft, step),
  }
}
