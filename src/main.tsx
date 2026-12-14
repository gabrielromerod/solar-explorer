import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {location.pathname === '/signed-in' &&
    new URLSearchParams(location.search).has('error') ? (
      <main className="intake">
        <h1>Sign-in link expired</h1>
        <a href="/">Request a new link</a>
      </main>
    ) : (
      <App />
    )}
  </StrictMode>,
)
