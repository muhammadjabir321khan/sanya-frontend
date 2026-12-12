import type { FetchError } from 'ofetch'
import type { ApiEnvelope } from '~/types/api'

/** Normalised error thrown by useApi(), so pages can show field errors uniformly. */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public errors: Record<string, string[]> = {},
    public meta: Record<string, unknown> = {},
  ) {
    super(message)
  }

  first(field: string): string | undefined {
    return this.errors[field]?.[0]
  }
}

export function toApiError(e: unknown): ApiError {
  if (e instanceof ApiError) return e
  const fe = e as FetchError<ApiEnvelope<unknown>>
  const body = fe?.data
  if (body && typeof body === 'object' && 'message' in body) {
    return new ApiError(body.message, fe.statusCode ?? 500, body.errors ?? {}, (body.meta as Record<string, unknown> | undefined) ?? {})
  }
  return new ApiError('Cannot reach SaniyaParts. Check your connection and try again.', fe?.statusCode ?? 0)
}
