import { describe, expect, it, vi } from 'vitest'

vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ id: 'client' }) }))

import { getSupabase, onSupabaseReady } from './supabase.ts'

describe('onSupabaseReady', () => {
  it('runs before the caller that loaded the client resumes, and at once afterwards', async () => {
    const order: string[] = []
    onSupabaseReady(() => order.push('ready'))
    await getSupabase().then(() => order.push('caller'))
    expect(order).toEqual(['ready', 'caller'])

    const late = vi.fn()
    onSupabaseReady(late)
    expect(late).toHaveBeenCalledTimes(1)
  })
})
