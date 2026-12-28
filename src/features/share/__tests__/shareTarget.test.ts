import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls: { columns: string; header?: [string, string] }[] = []
let answers: { data: unknown; error: unknown }[] = []
vi.mock('@/lib/supabase.ts', () => ({
  getSupabase: async () => ({
    from: () => ({
      select: (columns: string) => {
        const call: (typeof calls)[number] = { columns }
        calls.push(call)
        const chain = {
          eq: () => chain,
          setHeader: (k: string, v: string) => { call.header = [k, v]; return chain },
          maybeSingle: async () => answers.shift() ?? { data: null, error: null },
        }
        return chain
      },
    }),
  }),
}))
const { fetchShareTarget } = await import('../shareTarget.ts')

const ID = '26ba3a5b-43a7-4e5d-ae86-4abb11865e4e'
const row = { id: ID, name: 'B', class_slug: 'cra', level: 200, visibility: 'unlisted', updated_at: '2026-12-01T00:00:00Z' }

beforeEach(() => { calls.length = 0; answers = [] })

describe('fetchShareTarget', () => {
  it('reads the short code through the build link header, so an unlisted build answers', async () => {
    answers = [{ data: { ...row, short_code: 'aB3dE9xQ' }, error: null }]
    await expect(fetchShareTarget(ID)).resolves.toEqual({ ...row, short_code: 'aB3dE9xQ' })
    expect(calls[0].columns).toContain('short_code')
    expect(calls[0].header).toEqual(['x-build-id', ID])
  })

  it('reads the build without a code where the column does not exist yet', async () => {
    answers = [{ data: null, error: { code: '42703', message: 'column builds.short_code does not exist' } }, { data: row, error: null }]
    await expect(fetchShareTarget(ID)).resolves.toEqual({ ...row, short_code: null })
    expect(calls[1].columns).not.toContain('short_code')
  })

  it('never hands out a code that is not in the server format', async () => {
    answers = [{ data: { ...row, short_code: '../evil' }, error: null }]
    await expect(fetchShareTarget(ID)).resolves.toMatchObject({ short_code: null })
  })

  it('answers null when the build cannot be read', async () => {
    answers = [{ data: null, error: { code: '500', message: 'down' } }]
    await expect(fetchShareTarget(ID)).resolves.toBeNull()
    await expect(fetchShareTarget(ID)).resolves.toBeNull()
  })
})
