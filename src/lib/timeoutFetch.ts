/** Database calls (PostgREST: tables and RPCs) give up after this long without
 * an answer, or without another piece of its body. */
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
  const inTime = async <T>(step: Promise<T>) => {
    const timer = setTimeout(() => controller.abort(new DOMException('Database request timed out', 'TimeoutError')), DB_TIMEOUT_MS)
    try { return await step } finally { clearTimeout(timer) }
  }
  const res = await inTime(base(input, { ...init, signal: controller.signal }))
  // These statuses may not carry a body: new Response() would throw.
  if (!res.body || [204, 205, 304].includes(res.status)) return res
  // fetch settles on the headers; the body can still stall. Each piece gets
  // its own time, so a slow connection that keeps receiving is not cut off.
  const reader = res.body.getReader()
  return new Response(new ReadableStream({
    async pull(out) {
      const { done, value } = await inTime(reader.read())
      if (done) out.close()
      else out.enqueue(value)
    },
    cancel: reason => reader.cancel(reason),
  }), { status: res.status, statusText: res.statusText, headers: res.headers })
}
