import { BillPhotoReader } from './clients/BillPhotoReader.ts'
import { limits } from './store.ts'

const { env } = process

/** One client for each provider, sharing the app's limits. */
export const photoReader = new BillPhotoReader({
  key: env.OPENAI_API_KEY,
  model: env.OPENAI_MODEL || undefined,
  reserve: () => limits.reserve('photo'),
})
