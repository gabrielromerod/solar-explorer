import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { noncePlaceholder } from './shared/csp.ts'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react()],
  build: { license: { fileName: 'assets/dependency-licenses.txt' } },
  // Only our server replaces it, so the development server goes without.
  html: command === 'build' ? { cspNonce: noncePlaceholder } : undefined,
  server: {
    proxy: {
      '/api/': 'http://127.0.0.1:3000',
    },
  },
}))
