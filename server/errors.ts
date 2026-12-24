import type { ErrorRequestHandler, RequestHandler } from 'express'
import { z } from 'zod'
import { AppError, failures } from '../shared/contracts/error.ts'

export { AppError }

// Body-parser errors include a type. An upstream HTTP status alone is ambiguous.
const requestError = z.object({
  type: z.enum([
    'entity.parse.failed',
    'entity.too.large',
    'charset.unsupported',
    'encoding.unsupported',
    'request.aborted',
    'request.size.invalid',
  ]),
  status: z.int().min(400).max(499),
})

function asAppError(error: unknown) {
  if (error instanceof AppError) return error
  return new AppError(
    requestError.safeParse(error).success ? 'invalid_request' : 'unexpected',
    { cause: error },
  )
}

export const unknownPath: RequestHandler = () => {
  throw new AppError('not_found')
}

export const sendError: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error)
  const failure = asAppError(error)
  const { status } = failures[failure.code]
  if (status >= 500) {
    // Paths, provider messages, stacks and Zod issues can contain private data.
    const route = req.route?.path
    console.error({
      method: req.method,
      route: typeof route === 'string' ? route : 'unmatched',
      code: failure.code,
      status,
      validation: failure.cause instanceof z.ZodError,
    })
  }
  if (failure.retryAfter) res.set('Retry-After', String(failure.retryAfter))
  res.status(status).set('Cache-Control', 'no-store').json(failure.toResponse())
}
