import type { ErrorRequestHandler, RequestHandler } from 'express'
import {
  apiError,
  failures,
  type ErrorCode,
} from '../shared/contracts/error.ts'

type Details = {
  message?: string
  /** Seconds until a limit resets. */
  retryAfter?: number
  /** What really went wrong. It goes to the log and never to the browser. */
  cause?: unknown
}

/** A failure the person can be told about. */
export class AppError extends Error {
  code: ErrorCode
  retryAfter?: number

  constructor(code: ErrorCode, { message, retryAfter, cause }: Details = {}) {
    super(message ?? failures[code].message, { cause })
    this.code = code
    this.retryAfter = retryAfter
  }
}

/** Turns anything thrown into an AppError without keeping its message. */
function asAppError(error: unknown) {
  if (error instanceof AppError) return error
  // Express gives unreadable, oversized and malformed requests a 4xx status.
  const status = (error as { status?: unknown } | null)?.status
  return new AppError(
    typeof status === 'number' && status >= 400 && status < 500
      ? 'invalid_request'
      : 'unexpected',
    { cause: error },
  )
}

export const unknownPath: RequestHandler = () => {
  throw new AppError('not_found')
}

export const sendError: ErrorRequestHandler = (error, req, res, next) => {
  const failure = asAppError(error)
  const { status, retryable } = failures[failure.code]
  if (status >= 500) {
    // Request bodies hold bills, so only the cause is logged.
    const cause = failure.cause ?? failure
    console.error(
      `${req.method} ${req.path}: ${failure.code}`,
      cause instanceof Error ? (cause.stack ?? cause.message) : cause,
    )
  }
  if (res.headersSent) return next(error)
  if (failure.retryAfter) res.set('Retry-After', String(failure.retryAfter))
  res
    .status(status)
    .set('Cache-Control', 'no-store')
    .json(
      apiError.parse({
        code: failure.code,
        message: failure.message,
        retryable,
        retryAfter: failure.retryAfter,
      }),
    )
}
