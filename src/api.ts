import type { z } from 'zod'
import { AppError, apiError, failures } from '../shared/contracts/error.ts'

export { AppError }

/** Only errors with an explicit public message belong on screen. */
export function userMessage(error: unknown) {
  return error instanceof AppError ? error.message : failures.unexpected.message
}

export function retryQuery(count: number, error: unknown) {
  return (
    count < 2 &&
    error instanceof AppError &&
    error.retryable &&
    !error.retryAfter &&
    error.code !== 'too_many_requests'
  )
}

function responseError(status: number, data: unknown) {
  const known = apiError.safeParse(data)
  if (known.success && failures[known.data.code].status === status)
    return new AppError(known.data.code, known.data)

  // Better Auth and proxies have their own error formats.
  switch (status) {
    case 400:
      return new AppError('invalid_request')
    case 401:
      return new AppError('signed_out')
    case 429:
      return new AppError('too_many_requests')
    case 503:
      return new AppError('service_unavailable')
    default:
      return new AppError('unexpected')
  }
}

type Options = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
}

/**
 * Sends a request to our server and checks the answer against its schema. It
 * throws an AppError, or the abort reason when the caller cancels.
 */
async function request<T>(
  path: string,
  schema: z.ZodType<T>,
  { body, signal, method = body === undefined ? 'GET' : 'POST' }: Options = {},
): Promise<T> {
  let response: Response
  let text: string
  try {
    response = await fetch(path, {
      method,
      signal,
      cache: 'no-store',
      ...(body !== undefined && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    })
    text = await response.text()
  } catch {
    signal?.throwIfAborted()
    throw new AppError('service_unavailable')
  }

  let data: unknown
  if (text && response.headers.get('content-type')?.includes('json')) {
    try {
      data = JSON.parse(text)
    } catch {
      if (response.ok) throw new AppError('unexpected')
    }
  }
  if (!response.ok) throw responseError(response.status, data)
  const result = schema.safeParse(data)
  if (!result.success) throw new AppError('unexpected')
  return result.data
}

export const api = { request }
