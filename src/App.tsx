import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Suspense, useEffect, useRef } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router'
import { routes } from '../shared/routes'
import { ApiFailure } from './api'
import { DraftProvider } from './draft/DraftProvider'
import { canOpen, nextStep, type Step } from './draft/steps'
import { useDraft } from './draft/useDraft'
import Account from './homes/Account'
import { HomeSync } from './homes/HomeSync'
import SignedInOnly from './homes/SignedInOnly'
import { SessionProvider } from './homes/SessionProvider'
import SignIn, { SignedIn } from './homes/SignIn'
import AddBill from './start/AddBill'
import Address from './start/Address'
import Habits from './start/Habits'
import SampleRoof from './start/SampleRoof'
import Roof from './start/Roof'
import SolarDate from './start/SolarDate'
import { stepRoute } from './start/useStep'
import Terms from './Terms'
import { loadedPage } from './ui/loadedPage'
import Recover from './ui/Recover'
import Screen from './ui/Screen'

// The report has most of the app's charts, so it has its own files.
const report = () => import('./summary/Summary')
const homes = () => import('./homes/Homes')
const Today = loadedPage(async () => (await report()).Today)
const YourHome = loadedPage(async () => (await report()).YourHome)
const YourBill = loadedPage(async () => (await report()).YourBill)
const YourSolar = loadedPage(async () => (await report()).YourSolar)
const Upgrades = loadedPage(
  async () => (await import('./summary/Upgrades')).default,
)
const Homes = loadedPage(async () => (await homes()).Homes)
const HomeDetail = loadedPage(async () => (await homes()).HomeDetail)
const pages = [
  Today,
  YourHome,
  YourBill,
  YourSolar,
  Upgrades,
  Homes,
  HomeDetail,
]

/** Opens a step, or the first one that still needs an answer. */
function Needs({ step }: { step: Step }) {
  const [draft] = useDraft()
  if (draft.sample?.roof) {
    if (step === 'address') return <Navigate replace to={routes.roof} />
    if (step === 'roof') return <SampleRoof />
  }
  return canOpen(draft, step) ? (
    <Outlet />
  ) : (
    <Navigate replace to={stepRoute[nextStep(draft)]} />
  )
}

/**
 * Moves keyboard and screen reader focus to the heading of each new page. It
 * sits beside the pages, so it waits with them while one is loading.
 */
function HeadingFocus() {
  const { pathname } = useLocation()
  const shown = useRef(pathname)
  useEffect(() => {
    if (shown.current === pathname) return
    shown.current = pathname
    window.scrollTo(0, 0)
    document.querySelector('h1')?.focus({ preventScroll: true })
  }, [pathname])
  return null
}

/** Shows while a page that wasn't loaded yet arrives. */
const Opening = () => (
  <Screen title="Opening your report">
    <p role="status">One moment…</p>
  </Screen>
)

function Pages() {
  // Ready before anyone gets there. A failure shows up when they open it.
  useEffect(() => {
    for (const page of pages) page.preload()
  }, [])
  return (
    <Suspense fallback={<Opening />}>
      <Routes>
        <Route path={routes.bill} element={<AddBill />} />
        <Route element={<Needs step="address" />}>
          <Route path={routes.address} element={<Address />} />
        </Route>
        <Route element={<Needs step="roof" />}>
          <Route path={routes.roof} element={<Roof />} />
        </Route>
        <Route element={<Needs step="solar" />}>
          <Route path={routes.solar} element={<SolarDate />} />
        </Route>
        <Route element={<Needs step="habits" />}>
          <Route path={routes.habits} element={<Habits />} />
        </Route>
        <Route element={<Needs step="summary" />}>
          <Route path={routes.today} element={<Today />} />
          <Route path={routes.yourHome} element={<YourHome />} />
          <Route path={routes.yourBill} element={<YourBill />} />
          <Route path={routes.yourSolar} element={<YourSolar />} />
          <Route path={routes.upgrades} element={<Upgrades />} />
        </Route>
        <Route element={<SignedInOnly />}>
          <Route path={routes.homes} element={<Homes />} />
          <Route path={routes.home} element={<HomeDetail />} />
          <Route path={routes.account} element={<Account />} />
        </Route>
        <Route path={routes.signIn} element={<SignIn />} />
        <Route path={routes.signedIn} element={<SignedIn />} />
        <Route path={routes.terms} element={<Terms />} />
        <Route path="*" element={<Navigate replace to={routes.bill} />} />
      </Routes>
      <HeadingFocus />
    </Suspense>
  )
}

const queries = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, error) =>
        count < 2 && error instanceof ApiFailure && error.retryable,
    },
  },
})

export default function App() {
  return (
    <QueryClientProvider client={queries}>
      <SessionProvider>
        <DraftProvider>
          <HomeSync>
            <Recover>
              <Pages />
            </Recover>
          </HomeSync>
        </DraftProvider>
      </SessionProvider>
    </QueryClientProvider>
  )
}
