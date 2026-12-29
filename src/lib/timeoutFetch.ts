/** Database calls (PostgREST: tables and RPCs) give up after this long. */
export const DB_TIMEOUT_MS = 15_000

/**
 * fetch for the Supabase client: a database request that hangs is aborted
 * after DB_TIMEOUT_MS, so pages show their "couldn't load, try again" state
 * instead of "Loading..." forever. Auth (has its own retries) and storage
 * uploads (can be slow on purpose) are left alone, and so is a request that
 * already carries its own abort signal.
 */
export function timeoutFetch(input: RequestInfo | URL, init?: RequestInit, base: typeof fetch = fetch): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (!url.includes('/rest/v1/') || init?.signal || typeof AbortController === 'undefined') return base(input, init)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(new DOMException('Database request timed out', 'TimeoutError')), DB_TIMEOUT_MS)
  return base(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer))
}
