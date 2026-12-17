import { z } from 'zod'
import { authBase } from '../routes.ts'

export const accountPath = '/api/account'
export const modePath = accountPath + '/mode'
export const testPath = accountPath + '/test'
export const sessionPath = authBase + '/get-session'

export const accountMode = z.strictObject({ local: z.boolean() })
export const localLink = z.strictObject({ url: z.url() })

/** Test accounts use a domain that can never receive email. */
export const testDomain = '@example.com'

/** Better Auth's answer: the session and its user, or null for a guest. */
export const sessionAnswer = z
  .object({ user: z.object({ id: z.string().min(1), email: z.email() }) })
  .nullable()
  .transform(
    (answer) =>
      answer && {
        id: answer.user.id,
        email: answer.user.email,
        local: answer.user.email.endsWith(testDomain),
      },
  )
export type Account = NonNullable<z.output<typeof sessionAnswer>>
