/** Database calls (PostgREST: tables and RPCs) give up after this long without
 * an answer, and after this long again without the rest of its body. */
export const DB_TIMEOUT_MS = 15_000

/**
 * fetch for the Supabase client: a database request that hangs is aborted
 * after DB_TIMEOUT_MS, so pages show their "couldn't load, try again" state
 * instead of "Loading..." forever. Auth (has its own retries) and storage
 * uploads (can be slow on purpose) are left alone, and so is a request that
 * already carries its own abort signal.
 */
export async function timeoutFetch(input: RequestInfo | URL, init?: RequestInit, base: typeof fetch = fetch): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (!url.includes('/rest/v1/') || init?.signal || typeof AbortController === 'undefined') return base(input, init)
  const controller = new AbortController()
  const start = () => setTimeout(() => controller.abort(new DOMException('Database request timed out', 'TimeoutError')), DB_TIMEOUT_MS)
  let timer = start()
  try {
    const res = await base(input, { ...init, signal: controller.signal })
    // These statuses may not carry a body: new Response() would throw.
    if ([204, 205, 304].includes(res.status)) return res
    clearTimeout(timer)
    timer = start()
    // fetch settles on the headers; the body can still stall.
    return new Response(await res.arrayBuffer(), { status: res.status, statusText: res.statusText, headers: res.headers })
  } finally {
    clearTimeout(timer)
  }
}
