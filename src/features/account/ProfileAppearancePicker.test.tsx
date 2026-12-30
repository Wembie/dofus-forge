// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import '@/test/i18n.ts'
import { GALLERY_PAGE, ProfileAppearancePicker } from './ProfileAppearancePicker.tsx'
import { CLASS_AVATARS } from './classAvatars.ts'
import { EXCLUSIVE_REWARDS } from '@/features/profile/exclusiveRewards.ts'
import { parseCosmeticAsset, useCosmeticAssets } from '@/features/cosmetics/assets.ts'

afterEach(() => { cleanup(); useCosmeticAssets.setState({ items: [] }) })

const baseProps = {
  username: 'brasa', displayName: '', bio: '',
  avatar: null, banner: null, exclusiveAvatarSlug: null, exclusiveBannerSlug: null,
  unlocks: EXCLUSIVE_REWARDS.map(r => ({ slug: r.slug, threshold: r.threshold, progress: 0, eligible: false })),
  disabled: false, onChange: vi.fn(),
}

// Renders every portrait/item card in jsdom: about 1-2 s alone, but over 40 s
// when the whole suite runs in parallel on a loaded machine (seen with the repo
// folder syncing), past the global 20 s limit.
vi.setConfig({ testTimeout: 60_000 })

describe('ProfileAppearancePicker — exclusives filter', () => {
  it('filters events by per-kind ownership and clears a selected exclusive back to initials', () => {
    useCosmeticAssets.setState({ items: ['kerubim', 'evangelyne'].flatMap(character => (['avatar', 'banner'] as const).map(kind => parseCosmeticAsset({ id: `${character}_nowel_2026_${kind}`, kind, appearance_slug: `${character}_nowel_2026`, asset_path: `/${kind}s/exclusive/v1/${character}-nowel-2026.webp`, name_i18n: { es: `${character} de invierno` } })!)) })
    const onChange = vi.fn()
    render(<ProfileAppearancePicker {...baseProps} exclusiveAvatarSlug="kerubim_nowel_2026" onChange={onChange} unlocks={[
      { slug: 'kerubim_nowel_2026', threshold: 0, progress: 0, eligible: false, avatarEligible: true, bannerEligible: false },
      { slug: 'evangelyne_nowel_2026', threshold: 0, progress: 0, eligible: false, avatarEligible: false, bannerEligible: true },
    ]} />)
    fireEvent.click(screen.getByRole('button', { name: /appearance_open/ }))
    fireEvent.click(within(screen.getByRole('group', { name: 'cosmetic_source_filter' })).getByRole('radio', { name: 'cosmetic_source_event' }))
    expect(screen.queryByRole('combobox', { name: 'appearance_class' })).toBeNull()
    const portrait = document.querySelector('input[value="kerubim_nowel_2026"]') as HTMLInputElement
    expect(portrait.disabled).toBe(false)
    fireEvent.click(screen.getByRole('tab', { name: /appearance_tab_banners/ }))
    expect((document.querySelector('input[value="kerubim_nowel_2026"]') as HTMLInputElement).disabled).toBe(true)
    expect((document.querySelector('input[value="evangelyne_nowel_2026"]') as HTMLInputElement).disabled).toBe(false)
    fireEvent.click(screen.getByRole('tab', { name: /appearance_tab_avatars/ }))
    fireEvent.click(screen.getByRole('button', { name: 'account_avatar_default' }))
    fireEvent.click(screen.getByRole('button', { name: 'appearance_apply' }))
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ avatar: null, exclusiveAvatarSlug: null }))
  })
  it('renders the selected Bakara book portrait in the preview instead of the initial', () => {
    render(<ProfileAppearancePicker {...baseProps} username="wembie" exclusiveAvatarSlug="bakara_drunk_book" />)
    fireEvent.click(screen.getByRole('button', { name: /appearance_open/ }))
    const avatar = document.querySelector('.appearance-profile-card .account-avatar img') as HTMLImageElement
    expect(avatar).toBeTruthy()
    expect(avatar.getAttribute('src')).toBe('/avatars/exclusive/v1/bakara-drunk-book.webp')
    expect(document.querySelector('.appearance-profile-card .account-avatar')?.textContent).not.toBe('W')
  })
  it('the Exclusive toggle hides the regular gallery and skips the "no matches" empty state', () => {
    render(<ProfileAppearancePicker {...baseProps} />)
    fireEvent.click(screen.getByRole('button', { name: /appearance_open/ }))

    const toggle = screen.getByRole('radio', { name: 'cosmetic_source_streak' })
    fireEvent.click(toggle)

    expect(screen.queryByText('appearance_empty_title')).toBeNull()
    expect(screen.getAllByText('cosmetic_source_streak').length).toBeGreaterThan(0)
    for (const r of EXCLUSIVE_REWARDS) expect(screen.getByText(r.nameKey)).toBeTruthy()
  })

  it('an eligible exclusive is selectable; a locked one is disabled with its progress shown', () => {
    const unlocks = EXCLUSIVE_REWARDS.map(r => ({ slug: r.slug, threshold: r.threshold, progress: r.slug === 'kerubim' ? 7 : 0, eligible: r.slug === 'kerubim' }))
    render(<ProfileAppearancePicker {...baseProps} unlocks={unlocks} />)
    fireEvent.click(screen.getByRole('button', { name: /appearance_open/ }))
    fireEvent.click(screen.getByRole('radio', { name: 'cosmetic_source_streak' }))

    const radios = screen.getAllByRole('radio') as HTMLInputElement[]
    const unlockedOne = radios.find(r => r.value === 'kerubim')!
    const lockedOne = radios.find(r => r.value === 'goultard')!
    expect(unlockedOne.disabled).toBe(false)
    expect(lockedOne.disabled).toBe(true)
  })
})

describe('ProfileAppearancePicker — scrolling', () => {
  afterEach(() => vi.restoreAllMocks())

  // CSS is not loaded in jsdom: stub the gallery's overflow (visible: the library scrolls; auto: the gallery does)
  const frames: FrameRequestCallback[] = []

  function mount(galleryOverflow: 'auto' | 'visible') {
    const real = window.getComputedStyle.bind(window)
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      const style = real(el, pseudo)
      if (el.classList.contains('appearance-gallery')) Object.defineProperty(style, 'overflowY', { value: galleryOverflow })
      return style
    })
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => { frames.push(cb); return frames.length })
    render(<ProfileAppearancePicker {...baseProps} />)
    fireEvent.click(screen.getByRole('button', { name: /appearance_open/ }))
    return { library: document.querySelector('.appearance-library') as HTMLElement, gallery: () => document.querySelector('.appearance-gallery') as HTMLElement }
  }

  function inspectAndReturn(scrolled: HTMLElement) {
    scrolled.scrollTop = 800
    fireEvent.click(document.querySelector('.appearance-art-inspect') as HTMLElement)
    expect(scrolled.scrollTop).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'account_avatar_back' }))
    act(() => { for (const cb of frames.splice(0)) cb(0) })
  }

  it('when the whole library scrolls, opening a portrait starts at its top and going back restores the spot', () => {
    const { library } = mount('visible')
    inspectAndReturn(library)
    expect(library.scrollTop).toBe(800)
    library.scrollTop = 500
    fireEvent.click(screen.getByRole('tab', { name: /appearance_tab_banners/ }))
    expect(library.scrollTop).toBe(0)
  })

  it('if the gallery is its own scroller, it keeps its position across an inspection', () => {
    const { library, gallery } = mount('auto')
    inspectAndReturn(gallery())
    expect(gallery().scrollTop).toBe(800)
    expect(library.scrollTop).toBe(0)
  })
})

describe('ProfileAppearancePicker — scroll layout', () => {
  // The filters above the gallery fill most of a laptop window too (not only a phone): the whole
  // library must scroll at every width, outside any media query.
  const css = readFileSync(join(__dirname, 'profileAppearance.css'), 'utf8')
  const outsideMedia = css.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '')

  it('scrolls the whole library at every width, with the tabs on top and the gallery in its flow', () => {
    expect(outsideMedia).toMatch(/\.appearance-library\s*\{[^}]*overflow-y:\s*auto/)
    expect(outsideMedia).toMatch(/\.appearance-library > \.appearance-tabs\s*\{[^}]*position:\s*sticky/)
    expect(outsideMedia).toMatch(/\.appearance-library > \.appearance-gallery, \.appearance-library > \.appearance-inspection\s*\{[^}]*overflow:\s*visible/)
  })
})

describe('ProfileAppearancePicker — progressive gallery', () => {
  afterEach(() => vi.unstubAllGlobals())
  // Plain selectors: role queries compute the accessible name of every card on each call, which
  // made paging through the whole catalog take 25 s+ under a parallel run.
  const cards = () => document.querySelectorAll('.appearance-gallery > .appearance-art-grid .appearance-art-inspect').length
  const more = () => document.querySelector<HTMLButtonElement>('.appearance-more > button')

  it('shows the fourteenth head as new and previews it before applying', () => {
    const onChange = vi.fn()
    render(<ProfileAppearancePicker {...baseProps} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: /appearance_open/ }))
    fireEvent.change(screen.getByLabelText('appearance_class'), { target: { value: 'iop' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'appearance_new' }))
    expect(cards()).toBe(2)
    fireEvent.change(screen.getByLabelText('appearance_face'), { target: { value: '14' } })
    expect(cards()).toBe(2)
    const option = screen.getByDisplayValue('/avatars/classes/v1/iop-look-14-f.webp')
    fireEvent.click(within(option.closest('article')!).getByRole('button'))
    expect(document.querySelector('.appearance-inspection img')?.getAttribute('src')).toBe('/avatars/classes/v1/iop-look-14-f.webp')
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'account_avatar_use' }))
    fireEvent.click(screen.getByRole('button', { name: 'appearance_apply' }))
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ avatar: '/avatars/classes/v1/iop-look-14-f.webp' }))
  })

  it('resets an unavailable face when switching to Bellaphone', () => {
    render(<ProfileAppearancePicker {...baseProps} />)
    fireEvent.click(screen.getByRole('button', { name: /appearance_open/ }))
    fireEvent.change(screen.getByLabelText('appearance_face'), { target: { value: '14' } })
    fireEvent.change(screen.getByLabelText('appearance_class'), { target: { value: 'bellaphone' } })
    const face = screen.getByLabelText('appearance_face') as HTMLSelectElement
    expect(face.value).toBe('all')
    expect([...face.options].some(option => option.value === '14')).toBe(false)
    expect(cards()).toBe(20)
    fireEvent.change(face, { target: { value: '10' } })
    expect(screen.getByDisplayValue('/avatars/classes/v1/bellaphone-look-10-f.webp')).toBeTruthy()
  })

  it('opens on the first page and adds one page per "show more" until the catalog is complete', () => {
    render(<ProfileAppearancePicker {...baseProps} />)
    fireEvent.click(screen.getByRole('button', { name: /appearance_open/ }))
    expect(cards()).toBe(GALLERY_PAGE)
    fireEvent.click(more()!)
    expect(cards()).toBe(2 * GALLERY_PAGE)
    while (more()) fireEvent.click(more()!)
    expect(cards()).toBe(CLASS_AVATARS.length)
  })

  it('starts a new list from the first page and keeps collectibles until every portrait is shown', () => {
    render(<ProfileAppearancePicker {...baseProps} />)
    fireEvent.click(screen.getByRole('button', { name: /appearance_open/ }))
    expect(document.querySelector('.appearance-exclusive-section')).toBeNull()
    fireEvent.click(more()!)
    fireEvent.change(screen.getByLabelText('appearance_class'), { target: { value: 'iop' } })
    expect(cards()).toBe(CLASS_AVATARS.filter(a => a.classId === 'iop').length)
    expect(more()).toBeNull()
    fireEvent.change(screen.getByLabelText('appearance_class'), { target: { value: 'all' } })
    expect(cards()).toBe(GALLERY_PAGE)
    while (more()) fireEvent.click(more()!)
    expect(document.querySelector('.appearance-exclusive-section')).not.toBeNull()
  })

  it('loads the next page by itself when the end of the list comes into view', () => {
    const observers: { cb: IntersectionObserverCallback; node?: Element }[] = []
    vi.stubGlobal('IntersectionObserver', class {
      entry: { cb: IntersectionObserverCallback; node?: Element }
      constructor(cb: IntersectionObserverCallback) { this.entry = { cb }; observers.push(this.entry) }
      observe(node: Element) { this.entry.node = node }
      disconnect() { observers.splice(observers.indexOf(this.entry), 1) }
    })
    render(<ProfileAppearancePicker {...baseProps} />)
    fireEvent.click(screen.getByRole('button', { name: /appearance_open/ }))
    expect(observers).toHaveLength(1)
    expect(observers[0].node?.className).toBe('appearance-more')
    act(() => observers[0].cb([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver))
    expect(cards()).toBe(GALLERY_PAGE)
    act(() => observers[0].cb([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver))
    expect(cards()).toBe(2 * GALLERY_PAGE)
  })
})

describe('ProfileAppearancePicker — banner thumbnails', () => {
  it('lists banners with thumbnails but previews the chosen one at full size', () => {
    render(<ProfileAppearancePicker {...baseProps} banner="/banners/locations/v1/pandala.webp" />)
    fireEvent.click(screen.getByRole('button', { name: /appearance_open/ }))
    fireEvent.click(screen.getByRole('tab', { name: /appearance_tab_banners/ }))
    const cards = [...document.querySelectorAll('.appearance-art-inspect > img')] as HTMLImageElement[]
    expect(cards.length).toBeGreaterThan(0)
    for (const img of cards) expect(img.getAttribute('src')).toMatch(/\/banners\/(locations|exclusive)\/v1\/thumbs\/[a-z0-9-]+\.webp$/)
    const preview = [...document.querySelectorAll('img')].find(img => img.getAttribute('src') === '/banners/locations/v1/pandala.webp')
    expect(preview).toBeTruthy()
  })
})
