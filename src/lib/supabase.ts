import type { SupabaseClient } from '@supabase/supabase-js'
import { timeoutFetch } from './timeoutFetch.ts'

// Lazy singleton: keeps @supabase/supabase-js (~230KB) out of the eager
// main bundle for visitors who never touch auth/cloud builds. Loaded as
// its own chunk the moment auth actually initializes (root.tsx mount).
let client: SupabaseClient | null = null
let clientPromise: Promise<SupabaseClient> | null = null
let readyListeners: ((client: SupabaseClient) => void)[] = []

/** Runs once the client exists, before any getSupabase() caller resumes, so
 * an auth subscription made here sees the sign-in that loaded the client. */
export function onSupabaseReady(listener: (client: SupabaseClient) => void): void {
  if (client) listener(client)
  else readyListeners.push(listener)
}

export function getSupabase(): Promise<SupabaseClient> {
  if (client) return Promise.resolve(client)
  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js').then(({ createClient }) => {
      const url = import.meta.env.VITE_SUPABASE_URL
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
      if (!url || !anonKey) {
        console.warn(
          'Supabase env vars missing — VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY. ' +
          'Auth/cloud-build features will fail until .env is set (see .env.example).'
        )
      }
      // Prerendering (Node) only reads public data: no session to keep, and
      // no token-refresh timer to hold the build process open.
      client = createClient(url ?? '', anonKey ?? '', typeof window === 'undefined'
        ? { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
        : { global: { fetch: (input, init) => timeoutFetch(input, init) } })
      const listeners = readyListeners
      readyListeners = []
      for (const listener of listeners) listener(client)
      return client
    }).catch(err => {
      // Don't cache the failure: the next call retries the import instead
      // of replaying this rejection until a full page reload.
      clientPromise = null
      throw err
    })
  }
  return clientPromise
}
