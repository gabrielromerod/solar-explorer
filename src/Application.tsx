import { Routes, Route, Navigate, useSearchParams, Link } from 'react-router'
import App from './App.tsx'
import { signedInPath, paths, stages } from '../shared/routes'

function Entry({ callback = false }: { callback?: boolean }) {
  const [params] = useSearchParams()
  if (callback && params.has('error'))
    return (
      <main className="intake">
        <h1>Sign-in link expired</h1>
        <Link to="/">Request a new link</Link>
      </main>
    )
  const view = params.get('view')
  return (
    <Navigate
      replace
      to={
        view === 'ev'
          ? paths.ev
          : view === 'solar'
            ? paths.solarHome
            : paths.welcome
      }
    />
  )
}
export default function Application() {
  const [params] = useSearchParams()
  if (params.has('view')) return <Entry />
  return (
    <Routes>
      {stages.map((stage) => (
        <Route
          key={stage}
          path={paths[stage]}
          element={<App stage={stage} />}
        />
      ))}
      <Route path={signedInPath} element={<Entry callback />} />
      <Route path="*" element={<Entry />} />
    </Routes>
  )
}
