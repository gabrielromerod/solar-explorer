import { defineConfig } from '@playwright/test'
const baseURL = 'http://localhost:4174'
export default defineConfig({
  testDir: './e2e',
  timeout: 30000,
  workers: 3,
  projects:
    process.env.TEST_EDGE === '1'
      ? [
          {
            name: 'Edge',
            use: {
              browserName: 'chromium',
              channel: 'msedge',
              colorScheme: 'dark',
              reducedMotion: 'no-preference',
            },
          },
        ]
      : ['chromium', 'firefox', 'webkit'].map((browserName) => ({
          name: browserName,
          use: { browserName },
        })),
  reporter: 'list',
  use: {
    baseURL,
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
  },
  webServer: {
    command: 'node e2e/serve.mjs',
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
    url: baseURL + '/api/health',
    env: {
      PORT: '4174',
      BETTER_AUTH_URL: baseURL,
      NODE_ENV: 'test',
      // Built with a test key for the stand-in for Google Maps.
      PAGES_FOLDER: 'dist-e2e',
      META_API_KEY: '',
      RESEND_API_KEY: '',
      BETTER_AUTH_SECRET: '',
    },
  },
})
