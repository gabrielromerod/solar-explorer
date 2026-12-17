import { z } from 'zod'

export const sceOnly =
  'We currently support Southern California Edison only. More utilities are coming soon.'

export const notABill =
  'This doesn’t look like an electricity bill. Choose your SCE bill as a PDF or photo.'
export const readerDown =
  'We can’t read photos or scans right now. Try the PDF from sce.com.'

/** What to do instead while a service can't be reached. */
export const unavailable = {
  photo: readerDown,
  roof: 'We can’t check roofs right now. Enter your panel count to continue.',
  address: 'We can’t look up addresses right now. Try again in a few minutes.',
  production:
    'We can’t estimate your solar right now. The rest of your report still works.',
} as const

/** Every way a request can fail: its status, and what the person reads. */
export const failures = {
  invalid_request: {
    status: 400,
    message:
      'Something in that request didn’t look right. Check it and try again.',
    retryable: false,
  },
  signed_out: {
    status: 401,
    message: 'Your session ended. Sign in to continue.',
    retryable: false,
  },
  guest_limit: {
    status: 403,
    message: 'Create a free account to add more bills.',
    retryable: false,
  },
  not_found: {
    status: 404,
    message: 'We couldn’t find that.',
    retryable: false,
  },
  changed_elsewhere: {
    status: 409,
    message: 'This home changed in another tab or on another device.',
    retryable: false,
  },
  not_sce_bill: { status: 422, message: sceOnly, retryable: false },
  unreadable_bill: {
    status: 422,
    message: 'We couldn’t read this bill. Try the PDF from sce.com.',
    retryable: false,
  },
  too_many_requests: {
    status: 429,
    message: 'You’ve reached the limit. Try again later.',
    retryable: true,
  },
  unexpected: {
    status: 500,
    message: 'That didn’t work. Try again.',
    retryable: true,
  },
  service_unavailable: {
    status: 503,
    message: 'We can’t connect right now. Check your connection and try again.',
    retryable: true,
  },
} as const

export type ErrorCode = keyof typeof failures

export const apiError = z.strictObject({
  code: z.enum(Object.keys(failures) as [ErrorCode, ...ErrorCode[]]),
  message: z.string().min(1),
  retryable: z.boolean(),
  /** Seconds until a limit resets. */
  retryAfter: z.int().positive().optional(),
})
export type ApiError = z.infer<typeof apiError>

/** Says when a limit resets, such as "Try again in 3 hours." */
export function limitMessage(seconds: number) {
  const [count, unit] =
    seconds < 90
      ? [1, 'minute']
      : seconds < 5400
        ? [Math.ceil(seconds / 60), 'minute']
        : seconds < 172800
          ? [Math.ceil(seconds / 3600), 'hour']
          : [Math.ceil(seconds / 86400), 'day']
  return `You’ve reached the limit. Try again in ${count} ${unit}${count === 1 ? '' : 's'}.`
}
