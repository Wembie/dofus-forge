// @vitest-environment jsdom
import { AVATAR_HEAD_SLOTS, CLASS_AVATARS } from '@/features/account/classAvatars.ts'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import { AccountPage } from '../AccountPage.tsx'
import { GALLERY_PAGE } from '@/features/account/ProfileAppearancePicker.tsx'
import { useAuthStore } from '@/store/authStore.ts'
import { COSMETICS_CHANGED, useCosmeticsStore } from '@/features/cosmetics/store.ts'
import { parseCosmeticAsset, useCosmeticAssets } from '@/features/cosmetics/assets.ts'

const profile = { id: 'me', username: 'brasa', display_name: 'Brasa', bio: null, avatar_url: null, builds_count: 2, followers_count: 1, following_count: 0 }
const updateProfile = vi.fn(async () => ({ error: null }))
const updateUsername = vi.fn(async () => ({ error: null }))

beforeEach(() => {
  useCosmeticsStore.setState({ userId: 'me', events: [], inventory: [], refresh: vi.fn().mockResolvedValue(undefined) })
  updateProfile.mockClear()
  updateUsername.mockClear()
  useAuthStore.setState({
    session: { user: { id: 'me', email: 'me@example.com', created_at: '2026-01-01T00:00:00Z' } } as never,
    profile: profile as never,
    loading: false,
    updateProfile,
    updateUsername,
  } as never)
})
afterEach(() => { cleanup(); useCosmeticAssets.setState({ items: [] }) })

const page = (appearance = true) => {
  const result = render(<MemoryRouter><AccountPage /></MemoryRouter>)
  if (appearance) fireEvent.click(screen.getByRole('button', { name: 'account_tab_appearance' }))
  return result
}

// The gallery renders its first page only: narrow it down the way a player would
const pickClass = (value: string) => fireEvent.change(screen.getByLabelText('appearance_class'), { target: { value } })
const searchBanners = (value: string) => fireEvent.change(screen.getByPlaceholderText('account_banner_search'), { target: { value } })

// Renders every portrait/item card in jsdom: about 1-2 s alone, but over 40 s
// when the whole suite runs in parallel on a loaded machine (seen with the repo
// folder syncing), past the global 20 s limit.
vi.setConfig({ testTimeout: 60_000 })
// waitFor's default 1 s is too short under the same load.
const SLOW = { timeout: 10_000 }

describe('AccountPage', () => {
  it('preserves an unsaved biography when cosmetic ownership refreshes', () => {
    page(false)
    fireEvent.change(screen.getByLabelText('auth_bio'), { target: { value: 'Mi próxima aventura' } })
    fireEvent(window, new Event(COSMETICS_CHANGED))
    expect((screen.getByLabelText('auth_bio') as HTMLTextAreaElement).value).toBe('Mi próxima aventura')
    expect(updateProfile).not.toHaveBeenCalled()
  })
  it('keeps the typed bio and display name when the rename works and the rest fails to save', async () => {
    updateUsername.mockImplementationOnce(async () => {
      useAuthStore.setState(s => ({ profile: { ...s.profile!, username: 'nueva-brasa' } }))
      return { error: null }
    })
    updateProfile.mockResolvedValueOnce({ error: 'timeout' } as never)
    page(false)
    fireEvent.change(screen.getByLabelText('auth_username'), { target: { value: 'nueva-brasa' } })
    fireEvent.change(screen.getByLabelText('auth_display_name'), { target: { value: 'Otra Brasa' } })
    fireEvent.change(screen.getByLabelText('auth_bio'), { target: { value: 'Mi próxima aventura' } })
    fireEvent.click(screen.getByRole('button', { name: /account_save/ }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('account_partial'), SLOW)
    expect((screen.getByLabelText('auth_bio') as HTMLTextAreaElement).value).toBe('Mi próxima aventura')
    expect((screen.getByLabelText('auth_display_name') as HTMLInputElement).value).toBe('Otra Brasa')
  })
  it('starts the password form empty for each session', () => {
    page(false)
    fireEvent.change(screen.getByLabelText('auth_new_password'), { target: { value: 'Forge2026!' } })
    fireEvent.change(screen.getByLabelText('auth_confirm_password'), { target: { value: 'Forge2026!' } })
    act(() => useAuthStore.setState({ session: null, profile: null }))
    act(() => useAuthStore.setState({
      session: { user: { id: 'other', email: 'other@example.com', created_at: '2026-01-01T00:00:00Z' } } as never,
      profile: { ...profile, id: 'other', username: 'otra' } as never,
    }))
    expect((screen.getByLabelText('auth_new_password') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('auth_confirm_password') as HTMLInputElement).value).toBe('')
  })
  it('previews a frame locally and saves it only with the profile', async () => {
    useCosmeticAssets.setState({ items: [parseCosmeticAsset({ id: 'frame_nowel_2026', kind: 'frame', asset_path: '/frames/v1/frame-nowel-2026.svg', name_i18n: { es: 'Marco del evento de la comunidad' } })!] })
    useCosmeticsStore.setState({ inventory: [{ id: 'frame_nowel_2026', kind: 'frame', appearanceSlug: null, assetPath: '/frames/v1/frame-nowel-2026.svg', selectionMode: 'included', owned: true, eligible: true, acquiredAt: '2026-12-24T12:00:00Z' }] })
    page()
    fireEvent.click(screen.getByRole('button', { name: 'appearance_open' }))
    fireEvent.click(screen.getByRole('tab', { name: /appearance_tab_frames/ }))
    fireEvent.click(screen.getByRole('radio', { name: /Marco del evento de la comunidad/ }))
    fireEvent.click(screen.getByRole('button', { name: 'appearance_apply' }))
    expect(updateProfile).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /account_save/ }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({ frame_mode: 'custom', cosmetic_frame_id: 'frame_nowel_2026' }), SLOW)
  })
  it.each(['bonta', 'moon', 'osavora', 'gisgoul', 'kontatras-castle', 'obscure-dimension'])('inspects %s without selecting it, then saves the explicit choice', async location => {
    page()
    fireEvent.click(screen.getByRole('button', { name: 'account_banner_change' }))
    searchBanners(location)
    const inspect = screen.getAllByRole('button', { name: 'account_banner_view' }).find(button => button.querySelector('img')?.getAttribute('src') === `/banners/locations/v1/thumbs/${location}.webp`)!
    inspect.focus()
    fireEvent.click(inspect)
    expect(screen.getByRole('img', { name: `profile_banner_location_${location}` }).getAttribute('src')).toBe(`/banners/locations/v1/${location}.webp`)
    expect((screen.getByRole('button', { name: /account_save/ }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'account_banner_back' }))
    const returned = () => screen.getAllByRole('button', { name: 'account_banner_view' }).find(button => button.querySelector('img')?.getAttribute('src') === `/banners/locations/v1/thumbs/${location}.webp`)!
    await waitFor(() => expect(document.activeElement).toBe(returned()), SLOW)
    fireEvent.click(returned())
    fireEvent.click(screen.getByRole('button', { name: 'account_banner_use' }))
    fireEvent.click(screen.getByRole('button', { name: 'appearance_apply' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), SLOW)
    expect(document.querySelector('.appearance-summary-cover > img')?.getAttribute('src')).toBe(`/banners/locations/v1/${location}.webp`)
    expect(updateProfile).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /account_save/ }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({ banner_url: `/banners/locations/v1/${location}.webp` }), SLOW)
  })

  it('discards an unsaved banner and can remove a previously saved one', async () => {
    useAuthStore.setState({ profile: { ...profile, banner_url: '/banners/locations/v1/pandala.webp' } } as never)
    page()
    fireEvent.click(screen.getByRole('button', { name: 'account_banner_change' }))
    fireEvent.click(screen.getByRole('button', { name: 'account_banner_remove' }))
    fireEvent.click(screen.getByRole('button', { name: 'appearance_apply' }))
    expect(document.querySelector('.appearance-summary-cover > img')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'account_discard' }))
    expect(document.querySelector('.appearance-summary-cover > img')?.getAttribute('src')).toBe('/banners/locations/v1/pandala.webp')
    fireEvent.click(screen.getByRole('button', { name: 'account_banner_change' }))
    fireEvent.click(screen.getByRole('button', { name: 'account_banner_remove' }))
    fireEvent.click(screen.getByRole('button', { name: 'appearance_apply' }))
    fireEvent.click(screen.getByRole('button', { name: /account_save/ }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({ banner_url: null }), SLOW)
  })

  it('keeps the selected banner after a failed save for retry', async () => {
    updateProfile.mockRejectedValueOnce(new Error('offline'))
    page()
    fireEvent.click(screen.getByRole('button', { name: 'account_banner_change' }))
    searchBanners('frigost')
    fireEvent.click(screen.getByDisplayValue('/banners/locations/v1/frigost.webp'))
    fireEvent.click(screen.getByRole('button', { name: 'appearance_apply' }))
    const save = screen.getByRole('button', { name: /account_save/ })
    fireEvent.click(save)
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('account_save_error'), SLOW)
    expect(document.querySelector('.appearance-summary-cover > img')?.getAttribute('src')).toBe('/banners/locations/v1/frigost.webp')
    fireEvent.click(save)
    await waitFor(() => expect(updateProfile).toHaveBeenCalledTimes(2), SLOW)
  })

  it('marks unsaved changes, discards them, and saves only what changed', async () => {
    page(false)
    const save = screen.getByRole('button', { name: /account_save/ }) as HTMLButtonElement
    expect(save.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('auth_bio'), { target: { value: 'Pyro' } })
    expect(save.disabled).toBe(false)
    expect(screen.getByRole('img', { name: 'account_unsaved' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'account_discard' }))
    expect((screen.getByLabelText('auth_bio') as HTMLTextAreaElement).value).toBe('')
    fireEvent.change(screen.getByLabelText('auth_bio'), { target: { value: 'Pyro' } })
    fireEvent.click(save)
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({ display_name: 'Brasa', bio: 'Pyro' }), SLOW)
    expect(updateUsername).not.toHaveBeenCalled()
  })
  it('keeps public identity separate and saves appearance without publishing an unsaved biography', async () => {
    page(false)
    expect(screen.queryByRole('button', { name: 'appearance_open' })).toBeNull()
    expect(document.querySelector('.cosmetic-event-card')).toBeNull()
    fireEvent.change(screen.getByLabelText('auth_bio'), { target: { value: 'Mi biografía pendiente' } })
    fireEvent.click(screen.getByRole('button', { name: 'account_tab_appearance' }))
    fireEvent.click(screen.getByRole('button', { name: 'auth_avatar_change' }))
    fireEvent.change(screen.getByLabelText('appearance_class'), { target: { value: 'iop' } })
    fireEvent.click(screen.getByDisplayValue('/avatars/classes/v1/iop-f.webp'))
    fireEvent.click(screen.getByRole('button', { name: 'appearance_apply' }))
    fireEvent.click(screen.getByRole('button', { name: /account_save/ }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({ avatar_url: '/avatars/classes/v1/iop-f.webp' }), SLOW)
    fireEvent.click(screen.getByRole('button', { name: /^account_tab_profile/ }))
    expect((screen.getByLabelText('auth_bio') as HTMLTextAreaElement).value).toBe('Mi biografía pendiente')
    fireEvent.click(screen.getByRole('button', { name: /account_save/ }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({ display_name: 'Brasa', bio: 'Mi biografía pendiente' }), SLOW)
  })

  it('asks before signing out', () => {
    const signOut = vi.fn(async () => {})
    useAuthStore.setState({ signOut } as never)
    page()
    fireEvent.click(screen.getByRole('button', { name: 'account_tab_session' }))
    fireEvent.click(screen.getByRole('button', { name: /auth_signout/ }))
    expect(signOut).not.toHaveBeenCalled()
    const buttons = screen.getAllByRole('button', { name: /auth_signout/ })
    fireEvent.click(buttons[buttons.length - 1])
    expect(signOut).toHaveBeenCalled()
  })

  it('previews a class portrait, discards it, then saves the chosen portrait', async () => {
    page()
    const url = '/avatars/classes/v1/iop-f.webp'
    const choose = () => {
      fireEvent.click(screen.getByRole('button', { name: 'auth_avatar_change' }))
      fireEvent.change(screen.getByLabelText('appearance_class'), { target: { value: 'iop' } })
      fireEvent.click(screen.getByDisplayValue(url))
      fireEvent.click(screen.getByRole('button', { name: 'appearance_apply' }))
    }
    choose()
    expect(document.querySelector('.appearance-avatar-trigger img')?.getAttribute('src')).toBe(url)
    expect(updateProfile).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'account_discard' }))
    expect(document.querySelector('.appearance-avatar-trigger img')).toBeNull()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), SLOW)
    choose()
    fireEvent.click(screen.getByRole('button', { name: /account_save/ }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({ avatar_url: url }), SLOW)
  })

  it('keeps the chosen avatar after a network failure so it can be retried', async () => {
    updateProfile.mockRejectedValueOnce(new Error('offline'))
    page()
    const url = '/avatars/classes/v1/xelor-m.webp'
    fireEvent.click(screen.getByRole('button', { name: 'auth_avatar_change' }))
    pickClass('xelor')
    fireEvent.click(screen.getByDisplayValue(url))
    fireEvent.click(screen.getByRole('button', { name: 'appearance_apply' }))
    const save = screen.getByRole('button', { name: /account_save/ }) as HTMLButtonElement
    fireEvent.click(save)
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('account_save_error'), SLOW)
    expect(save.disabled).toBe(false)
    expect(document.querySelector('.appearance-avatar-trigger img')?.getAttribute('src')).toBe(url)
    fireEvent.click(save)
    await waitFor(() => expect(updateProfile).toHaveBeenCalledTimes(2), SLOW)
  })

  it('can replace a saved class portrait with the initial avatar', async () => {
    useAuthStore.setState({ profile: { ...profile, avatar_url: '/avatars/classes/v1/cra-m.webp' } } as never)
    page()
    fireEvent.click(screen.getByRole('button', { name: 'auth_avatar_change' }))
    fireEvent.click(screen.getByRole('button', { name: 'account_avatar_default' }))
    fireEvent.click(screen.getByRole('button', { name: 'appearance_apply' }))
    fireEvent.click(screen.getByRole('button', { name: /account_save/ }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({ avatar_url: null }), SLOW)
  })

  it('opens the full illustration without choosing it and restores focus when returning', async () => {
    page()
    fireEvent.click(screen.getByRole('button', { name: 'auth_avatar_change' }))
    pickClass('iop')
    const card = screen.getByDisplayValue('/avatars/classes/v1/iop-f.webp').closest('article')!
    fireEvent.click(within(card).getByRole('button'))
    expect(screen.getByRole('img', { name: 'account_avatar_option' }).getAttribute('src')).toBe('/avatars/classes/v1/iop-f.webp')
    const back = screen.getByRole('button', { name: 'account_avatar_back' })
    expect(document.activeElement).toBe(back)
    expect((screen.getByRole('button', { name: /account_save/ }) as HTMLButtonElement).disabled).toBe(true)
    expect(updateProfile).not.toHaveBeenCalled()
    fireEvent.click(back)
    await waitFor(() => {
      const returnedCard = screen.getByDisplayValue('/avatars/classes/v1/iop-f.webp').closest('article')!
      expect(document.activeElement).toBe(within(returnedCard).getByRole('button'))
    }, SLOW)
    expect((screen.getByDisplayValue('/avatars/classes/v1/iop-f.webp') as HTMLInputElement).checked).toBe(false)
  })

  it('applies a portrait from its large preview only after the explicit action', async () => {
    page()
    fireEvent.click(screen.getByRole('button', { name: 'auth_avatar_change' }))
    pickClass('iop')
    fireEvent.click(within(screen.getByDisplayValue('/avatars/classes/v1/iop-f.webp').closest('article')!).getByRole('button'))
    fireEvent.click(screen.getByRole('button', { name: 'account_avatar_use' }))
    fireEvent.click(screen.getByRole('button', { name: 'appearance_apply' }))
    expect(document.querySelector('.appearance-avatar-trigger img')?.getAttribute('src')).toBe('/avatars/classes/v1/iop-f.webp')
    expect(document.querySelector('.account-identity img')).toBeNull()
    expect(updateProfile).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), SLOW)
    fireEvent.click(screen.getByRole('button', { name: /account_save/ }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({ avatar_url: '/avatars/classes/v1/iop-f.webp' }), SLOW)
  })

  it.each([2, 3, 4, 5, 6, 7, 12, 13, 14])('inspects and saves face %s without changing the old avatar on preview', async headSlot => {
    useAuthStore.setState({ profile: { ...profile, avatar_url: '/avatars/classes/v1/iop-f.webp' } } as never)
    page()
    fireEvent.click(screen.getByRole('button', { name: 'auth_avatar_change' }))
    pickClass('iop')
    const card = screen.getByDisplayValue(`/avatars/classes/v1/iop-look-${headSlot}-f.webp`).closest('article')!
    fireEvent.click(within(card).getByRole('button'))
    expect(screen.getByRole('img', { name: 'account_avatar_option' }).getAttribute('src')).toBe(`/avatars/classes/v1/iop-look-${headSlot}-f.webp`)
    expect(document.querySelector('.appearance-avatar-trigger img')?.getAttribute('src')).toBe('/avatars/classes/v1/iop-f.webp')
    expect(updateProfile).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'account_avatar_use' }))
    fireEvent.click(screen.getByRole('button', { name: 'appearance_apply' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), SLOW)
    fireEvent.click(screen.getByRole('button', { name: /account_save/ }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({ avatar_url: `/avatars/classes/v1/iop-look-${headSlot}-f.webp` }), SLOW)
  })

  it('finds localized class names without accents and explains an empty search', () => {
    page()
    fireEvent.click(screen.getByRole('button', { name: 'auth_avatar_change' }))
    const search = screen.getByRole('searchbox', { name: 'account_avatar_search' })
    fireEvent.change(search, { target: { value: 'zurcarak' } })
    expect(screen.getByDisplayValue('/avatars/classes/v1/ecaflip-m.webp')).toBeTruthy()
    expect(screen.queryByDisplayValue('/avatars/classes/v1/iop-f.webp')).toBeNull()
    expect(screen.getAllByRole('button', { name: 'account_avatar_view' })).toHaveLength(AVATAR_HEAD_SLOTS.length * 2)
    fireEvent.change(search, { target: { value: 'no-such-class' } })
    expect(screen.getByText('appearance_empty_title')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'account_avatar_view' })).toBeNull()
    expect(updateProfile).not.toHaveBeenCalled()
  })

  it('previews a combined appearance, cancels it, then applies and saves both choices together', async () => {
    page()
    const chooseCombination = () => {
      fireEvent.click(screen.getByRole('button', { name: 'appearance_open' }))
      pickClass('pandawa')
      fireEvent.click(screen.getByDisplayValue('/avatars/classes/v1/pandawa-look-5-m.webp'))
      fireEvent.click(screen.getByRole('tab', { name: /appearance_tab_banners/ }))
      searchBanners('grobe')
      fireEvent.click(screen.getByDisplayValue('/banners/locations/v1/grobe.webp'))
    }
    chooseCombination()
    expect(document.querySelector('.appearance-preview .account-avatar img')?.getAttribute('src')).toBe('/avatars/classes/v1/pandawa-look-5-m.webp')
    expect(document.querySelector('.appearance-preview .appearance-cover img')?.getAttribute('src')).toBe('/banners/locations/v1/grobe.webp')
    expect(document.querySelector('.appearance-avatar-trigger img')).toBeNull()
    expect((screen.getByRole('button', { name: /account_save/ }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'report_cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), SLOW)
    expect(updateProfile).not.toHaveBeenCalled()
    chooseCombination()
    fireEvent.click(screen.getByRole('button', { name: 'appearance_apply' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), SLOW)
    expect(document.querySelector('.appearance-avatar-trigger img')?.getAttribute('src')).toBe('/avatars/classes/v1/pandawa-look-5-m.webp')
    expect(updateProfile).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /account_save/ }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({ avatar_url: '/avatars/classes/v1/pandawa-look-5-m.webp', banner_url: '/banners/locations/v1/grobe.webp' }), SLOW)
  })

  it('combines class, gender, face and new filters and retains them across keyboard tab navigation', () => {
    page()
    fireEvent.click(screen.getByRole('button', { name: 'appearance_open' }))
    fireEvent.change(screen.getByLabelText('appearance_class'), { target: { value: 'ecaflip' } })
    fireEvent.click(within(screen.getByRole('group', { name: 'appearance_gender' })).getByRole('button', { name: 'gender_female' }))
    fireEvent.change(screen.getByLabelText('appearance_face'), { target: { value: '3' } })
    expect(screen.getAllByRole('button', { name: 'account_avatar_view' })).toHaveLength(1)
    expect(screen.getByDisplayValue('/avatars/classes/v1/ecaflip-look-3-f.webp')).toBeTruthy()
    fireEvent.click(screen.getByRole('checkbox', { name: 'appearance_new' }))
    expect(screen.getByText('appearance_empty_title')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('appearance_face'), { target: { value: String(Math.max(...AVATAR_HEAD_SLOTS)) } })
    expect(screen.getAllByRole('button', { name: 'account_avatar_view' })).toHaveLength(1)
    const avatarsTab = screen.getByRole('tab', { name: /appearance_tab_avatars/ })
    fireEvent.keyDown(avatarsTab, { key: 'ArrowRight' })
    const bannersTab = screen.getByRole('tab', { name: /appearance_tab_banners/ })
    expect(bannersTab.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(bannersTab)
    fireEvent.click(screen.getByRole('button', { name: 'appearance_category_adventures' }))
    expect(screen.getAllByRole('button', { name: 'account_banner_view' })).toHaveLength(18)
    expect(screen.getByDisplayValue('/banners/locations/v1/royal-gobball-court.webp')).toBeTruthy()
    fireEvent.keyDown(bannersTab, { key: 'Home' })
    expect((screen.getByLabelText('appearance_class') as HTMLSelectElement).value).toBe('ecaflip')
    expect(screen.getByRole('button', { name: 'gender_female' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getAllByRole('button', { name: 'account_avatar_view' })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'appearance_clear' }))
    // Back to the whole catalog: first page, then the rest one page at a time
    expect(screen.getAllByRole('button', { name: 'account_avatar_view' })).toHaveLength(GALLERY_PAGE)
    // Plain selectors from here: a role query names every card on each pass (slow under load)
    for (let more; (more = document.querySelector<HTMLButtonElement>('.appearance-more > button'));) fireEvent.click(more)
    expect(document.querySelectorAll('.appearance-gallery > .appearance-art-grid .appearance-art-inspect')).toHaveLength(CLASS_AVATARS.length)
    expect(updateProfile).not.toHaveBeenCalled()
  })
})

describe('account empty states', () => {
  // ".account-empty a" outranks ".site-primary", and painted the "Explore
  // builds" button's text in the accent color on its own accent background
  // (profile not found). Plain links only.
  it('keeps the accent link color off the primary buttons inside an empty state', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const css = readFileSync(join(__dirname, '..', '..', 'features', 'account', 'account.css'), 'utf8')
    expect(css).not.toMatch(/\.account-empty a\s*[,{]/)
    expect(css).toMatch(/\.account-empty a:not\(\.site-primary\)\s*\{[^}]*color:\s*var\(--accent\)/)
  })
})
