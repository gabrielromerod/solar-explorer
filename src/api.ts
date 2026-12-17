import type { z } from 'zod'
import {
  apiError,
  failures,
  type ApiError,
  type ErrorCode,
} from '../shared/contracts/error.ts'

/** A failed request. Its message is written for the person using the app. */
export class ApiFailure extends Error {
  code: ErrorCode
  retryable: boolean
  retryAfter?: number

  constructor({ code, message, retryable, retryAfter }: ApiError) {
    super(message)
    this.code = code
    this.retryable = retryable
    this.retryAfter = retryAfter
  }
}

const failure = (code: ErrorCode) => new ApiFailure({ code, ...failures[code] })

type Options = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
}

/**
 * Sends a request to our server and checks the answer against its schema. It
 * throws an ApiFailure, or the abort reason when the caller cancels.
 */
async function request<T>(
  path: string,
  schema: z.ZodType<T>,
  { body, signal, method = body === undefined ? 'GET' : 'POST' }: Options = {},
): Promise<T> {
  let response: Response
  let data: unknown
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
    const text = await response.text()
    data =
      text && response.headers.get('content-type')?.includes('json')
        ? JSON.parse(text)
        : undefined
  } catch {
    signal?.throwIfAborted()
    throw failure('service_unavailable')
  }
  if (!response.ok) {
    const known = apiError.safeParse(data)
    if (known.success) throw new ApiFailure(known.data)
    // Better Auth and proxies answer in their own format.
    throw failure(
      response.status === 429
        ? 'too_many_requests'
        : response.status === 401
          ? 'signed_out'
          : 'unexpected',
    )
  }
  const result = schema.safeParse(data)
  if (!result.success) throw failure('unexpected')
  return result.data
}

export const api = { request }
