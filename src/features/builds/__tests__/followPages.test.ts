import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createSupabaseMock, opArgs } from '@/test/supabaseMock.ts'

const supabaseState = vi.hoisted(() => ({ get: (): Promise<unknown> => Promise.reject(new Error('not set')) }))
vi.mock('@/lib/supabase.ts', () => ({ getSupabase: () => supabaseState.get() }))

import { fetchFollowers, fetchFollowing, FOLLOW_PAGE_SIZE } from '../api.ts'

let mock: ReturnType<typeof createSupabaseMock>
beforeEach(() => {
  mock = createSupabaseMock()
  supabaseState.get = () => Promise.resolve(mock.client)
})

const people = (n: number) => Array.from({ length: n }, (_, i) => ({ profiles: { id: `p${i}`, username: `u${i}`, display_name: null, avatar_url: null } }))

describe('follower lists', () => {
  it('asks for one page plus one row, newest first, and says whether more exist', async () => {
    mock.on('follows', { data: people(FOLLOW_PAGE_SIZE + 1) })
    const first = await fetchFollowers('u1')
    expect(first.data).toHaveLength(FOLLOW_PAGE_SIZE)
    expect(first.hasMore).toBe(true)
    const call = mock.callsTo('follows')[0]
    expect(opArgs(call, 'range')).toEqual([0, FOLLOW_PAGE_SIZE])
    expect(opArgs(call, 'order')).toEqual(['created_at', { ascending: false }])
    expect(call.ops).toContainEqual(['eq', ['following_id', 'u1']])
  })

  it('pages the following list and ends when a page comes back short', async () => {
    mock.on('follows', { data: people(3) })
    const page = await fetchFollowing('u1', 2)
    expect(page).toMatchObject({ hasMore: false, error: null })
    expect(page.data).toHaveLength(3)
    const call = mock.callsTo('follows')[0]
    expect(opArgs(call, 'range')).toEqual([2 * FOLLOW_PAGE_SIZE, 3 * FOLLOW_PAGE_SIZE])
    expect(call.ops).toContainEqual(['eq', ['follower_id', 'u1']])
  })

  it('reports a failure instead of an empty list', async () => {
    mock.on('follows', { data: null, error: { message: 'offline' } })
    await expect(fetchFollowers('u1')).resolves.toEqual({ data: [], hasMore: false, error: 'offline' })
    supabaseState.get = () => Promise.reject(new Error('chunk failed'))
    await expect(fetchFollowing('u1')).resolves.toEqual({ data: [], hasMore: false, error: 'chunk failed' })
  })
})
