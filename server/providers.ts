import { BillPhotoReader } from './clients/BillPhotoReader.ts'
import { GoogleClient } from './clients/GoogleClient.ts'
import { limits } from './store.ts'

const { env } = process

/** One client for each provider, sharing the app's limits. */
export const photoReader = new BillPhotoReader({
  key: env.OPENAI_API_KEY,
  model: env.OPENAI_MODEL || undefined,
  reserve: () => limits.reserve('photo'),
})

export const google = new GoogleClient({
  // The older name still works for keys made before addresses used Google.
  key: env.GOOGLE_SERVER_KEY || env.GOOGLE_SOLAR_API_KEY || undefined,
  reserve: (service) => limits.reserve(service),
})
