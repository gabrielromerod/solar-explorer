import { closeDatabase } from './account.ts'
import { createApp } from './app.ts'

const port = Number(process.env.PORT || 3000)
const server = createApp().listen(port, '127.0.0.1', () => {
  console.log(`Solar Explorer listening at http://127.0.0.1:${port}`)
})

function shutdown() {
  server.close(() => {
    void closeDatabase()
  })
}
process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)
