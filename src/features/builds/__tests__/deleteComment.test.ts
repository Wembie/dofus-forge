import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSupabaseMock, opArgs } from '@/test/supabaseMock.ts'

const supabaseState = vi.hoisted(() => ({ get: (): Promise<unknown> => Promise.reject(new Error('not set')) }))
vi.mock('@/lib/supabase.ts', () => ({ getSupabase: () => supabaseState.get() }))

import { deleteComment, fetchComments } from '../api.ts'

let mock: ReturnType<typeof createSupabaseMock>
beforeEach(() => {
  mock = createSupabaseMock()
  supabaseState.get = () => Promise.resolve(mock.client)
})

describe('deleteComment', () => {
  it('deletes only the given comment of the given author, counting the rows', async () => {
    mock.on('build_comments', { count: 1 }, 'delete')
    await expect(deleteComment('c1', 'me')).resolves.toEqual({ error: null })
    const call = mock.callsTo('build_comments', 'delete')[0]
    expect(opArgs(call, 'delete')).toEqual([{ count: 'exact' }])
    expect(call.ops).toContainEqual(['eq', ['id', 'c1']])
    expect(call.ops).toContainEqual(['eq', ['user_id', 'me']])
  })

  it('reports a delete RLS turned into zero rows (someone else\'s or already gone)', async () => {
    mock.on('build_comments', { count: 0 }, 'delete')
    await expect(deleteComment('c1', 'me')).resolves.toEqual({ error: 'not_deleted' })
  })

  it('passes a server error through', async () => {
    mock.on('build_comments', { error: { message: 'boom' } }, 'delete')
    await expect(deleteComment('c1', 'me')).resolves.toEqual({ error: 'boom' })
  })

  it('returns a failure instead of rejecting when supabase-js cannot load', async () => {
    supabaseState.get = () => Promise.reject(new Error('chunk failed'))
    await expect(deleteComment('c1', 'me')).resolves.toEqual({ error: 'chunk failed' })
  })
})

describe('fetchComments', () => {
  it('asks for parent_id, so the page knows which replies a delete takes along', async () => {
    mock.on('build_comments', { data: [] })
    await fetchComments('b1')
    expect(String(opArgs(mock.callsTo('build_comments')[0], 'select')?.[0])).toContain('parent_id')
  })
})
