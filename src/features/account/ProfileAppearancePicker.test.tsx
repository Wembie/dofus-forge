// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import '@/test/i18n.ts'
import { ProfileAppearancePicker } from './ProfileAppearancePicker.tsx'
import { EXCLUSIVE_REWARDS } from '@/features/profile/exclusiveRewards.ts'
import { parseCosmeticAsset, useCosmeticAssets } from '@/features/cosmetics/assets.ts'

afterEach(() => { cleanup(); useCosmeticAssets.setState({ items: [] }) })

const baseProps = {
  username: 'brasa', displayName: '', bio: '',
  avatar: null, banner: null, exclusiveAvatarSlug: null, exclusiveBannerSlug: null,
  unlocks: EXCLUSIVE_REWARDS.map(r => ({ slug: r.slug, threshold: r.threshold, progress: 0, eligible: false })),
  disabled: false, onChange: vi.fn(),
}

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
