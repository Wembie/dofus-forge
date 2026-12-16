import { describe, expect, it, vi } from 'vitest'
import { parseCosmeticEvents, claimCosmeticEvent, eventTitle, eventDescription, eventAwardedItems } from './api.ts'
const rpc = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase.ts', () => ({ getSupabase: async () => ({ rpc }) }))
const raw = { slug: 'christmas_2026', title_i18n: { es: 'Navidad del gremio', en: 'Guild Christmas', fr: 'Nowel de guilde', pt: 'Natal da guilda' }, description_i18n: { es: 'Un regalo nuevo.', en: 'A new gift.' }, starts_at: '2026-12-24T00:00:00Z', ends_at: '2026-12-25T00:00:00Z', server_now: '2026-12-24T01:00:00Z', state: 'active', claimed_at: null, choices: {}, items: [
  { id: 'evangelyne_nowel_2026_avatar', kind: 'avatar', appearance_slug: 'evangelyne_nowel_2026', asset_path: '/avatars/exclusive/v1/evangelyne-nowel-2026.webp', selection_mode: 'choice' },
  { id: 'frame_nowel_2026', kind: 'frame', asset_path: '/frames/v1/frame-nowel-2026.svg', selection_mode: 'included' },
] }
describe('cosmetic event API', () => {
  const bundleItems = raw.items.map(i => ({ ...i, group_slug: 'main', selection_mode: 'choice' }))
  const available = { slug: 'cra', title_i18n: { es: 'Ocra' }, items: bundleItems.map(i => i.id) }
  const standby = { slug: 'huppermage', title_i18n: { es: 'Hipermago' }, available: false, items: [] }
  const group = { slug: 'main', title_i18n: { es: 'Clase' }, mode: 'bundle', bundles: [available, standby] }
  it('parses available sets and information-only standby without assigning fake artwork', () => {
    const parsed = parseCosmeticEvents([{ ...raw, ends_at: null, groups: [group], items: bundleItems }])[0]
    expect(parsed.groups![0].bundles![1]).toMatchObject({ available: false, items: [] })
    expect(eventAwardedItems(parsed, { main: 'cra' }).map(i => i.id)).toEqual(available.items)
    expect(eventAwardedItems(parsed, { main: 'huppermage' })).toEqual([])
  })
  it('rejects malformed, duplicated and cross-group bundle metadata', () => {
    for (const bundles of [
      [{ ...available, items: [] }], [{ ...standby, items: [available.items[0]] }],
      [available, { ...standby, available: 'false' }], [available, available],
      [{ ...available, items: ['unknown'] }], [standby],
    ]) expect(parseCosmeticEvents([{ ...raw, groups: [{ ...group, bundles }], items: bundleItems }])).toEqual([])
    expect(parseCosmeticEvents([{ ...raw, groups: [group, group], items: bundleItems }])).toEqual([])
  })
  it('accepts a genuinely permanent campaign and preserves its claim visibility rule', () => {
    const parsed = parseCosmeticEvents([{ ...raw, ends_at: null, popup_mode: 'none', hide_after_claim: true }])[0]
    expect(parsed.endsAt).toBeNull()
    expect(parsed.popupMode).toBe('none')
    expect(parsed.hideAfterClaim).toBe(true)
    expect(parseCosmeticEvents([{ ...raw, ends_at: undefined }])).toEqual([])
    expect(parseCosmeticEvents([{ ...raw, ends_at: 'infinity' }])).toEqual([])
  })
  it('preserves the server window, independent choices and fixed frame', () => {
    const parsed = parseCosmeticEvents([{ ...raw, choices: { avatar: 'evangelyne_nowel_2026_avatar' } }])[0]
    expect(parsed.choices.avatar).toBe('evangelyne_nowel_2026_avatar')
    expect(parsed.items[1].selectionMode).toBe('included')
    expect(parsed.serverNow).toBe(raw.server_now)
  })
  it('rejects unsafe paths, missing event text, invalid dates and malformed frame IDs', () => {
    for (const invalid of [
      { ...raw, title_i18n: {} }, { ...raw, ends_at: raw.starts_at }, { ...raw, server_now: 'bad' },
      { ...raw, items: [{ ...raw.items[0], asset_path: 'https://example.invalid/image.webp' }] },
      { ...raw, items: [{ ...raw.items[1], id: '../unknown' }] },
    ]) expect(parseCosmeticEvents([invalid])).toEqual([])
  })
  it.each(['es', 'en', 'fr', 'pt'] as const)('uses the stored Christmas title in %s without a local campaign fallback', language => {
    const parsed = parseCosmeticEvents([raw])[0]
    expect(eventTitle(parsed, language)).toBe(raw.title_i18n[language])
    expect(eventDescription(parsed, language)).toBe(language === 'es' ? raw.description_i18n.es : raw.description_i18n.en)
  })
  it('renders a new database-defined event and arbitrary choice groups without a code entry', () => {
    const parsed = parseCosmeticEvents([{ ...raw, slug: 'community_summer', title_i18n: { es: 'Fiesta de la comunidad', en: 'Community party' }, description_i18n: { es: 'Una edición propia.' },
      groups: [{ slug: 'surprise', title_i18n: { es: 'Elige tu regalo' }, mode: 'one' }],
      items: [{ ...raw.items[0], group_slug: 'surprise' }], choices: { surprise: 'evangelyne_nowel_2026_avatar' } }])[0]
    expect(parsed.slug).toBe('community_summer')
    expect(parsed.title?.en).toBe('Community party')
    expect(parsed.groups?.[0].slug).toBe('surprise')
    expect(parsed.choices.surprise).toBe('evangelyne_nowel_2026_avatar')
  })
  it('sends no client time or ownership fields when claiming', async () => {
    rpc.mockResolvedValue({ data: { event_slug: raw.slug, claimed_at: raw.server_now, choices: { avatar: 'chosen' } }, error: null })
    await expect(claimCosmeticEvent(raw.slug, { avatar: 'chosen' })).resolves.toMatchObject({ error: null, choices: { avatar: 'chosen' } })
    expect(rpc).toHaveBeenCalledWith('claim_cosmetic_event', { p_event_slug: raw.slug, p_choices: { avatar: 'chosen' } })
  })
})
