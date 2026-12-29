// @vitest-environment jsdom
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { bannerImageProps, bannerThumbUrl, isProfileBannerUrl, PROFILE_BANNERS } from './profileBanners.ts'

afterEach(cleanup)

describe('profile banner thumbnails', () => {
  it('ships a small thumbnail next to every banner artwork', () => {
    for (const dir of ['public/banners/locations/v1', 'public/banners/exclusive/v1']) {
      const files = readdirSync(dir).filter(f => f.endsWith('.webp'))
      expect(files.length).toBeGreaterThan(0)
      for (const f of files) expect(existsSync(join(dir, 'thumbs', f)), `${dir}/thumbs/${f}`).toBe(true)
    }
  })

  it('maps banner artwork to its thumbnail and leaves anything else alone', () => {
    expect(bannerThumbUrl('/banners/locations/v1/pandala.webp')).toBe('/banners/locations/v1/thumbs/pandala.webp')
    expect(bannerThumbUrl('/banners/exclusive/v1/kerubim-nowel-2026.webp')).toBe('/banners/exclusive/v1/thumbs/kerubim-nowel-2026.webp')
    for (const url of ['/avatars/exclusive/v1/ogrest.webp', 'https://tracker.example/banner.webp', '/banners/locations/v1/thumbs/pandala.webp', '/banners/locations/v1/bonta.webp?x=1']) expect(bannerThumbUrl(url)).toBe(url)
  })

  it('never accepts a thumbnail as a stored profile banner', () => {
    for (const b of PROFILE_BANNERS) {
      expect(isProfileBannerUrl(b.url)).toBe(true)
      expect(isProfileBannerUrl(bannerThumbUrl(b.url))).toBe(false)
    }
  })

  it('offers the full artwork in srcset and falls back to it when the thumbnail is missing', () => {
    const url = '/banners/exclusive/v1/ogrest.webp'
    const { container } = render(<img alt="" {...bannerImageProps(url, '360px')} />)
    const img = container.querySelector('img')!
    expect(img.getAttribute('src')).toBe('/banners/exclusive/v1/thumbs/ogrest.webp')
    expect(img.getAttribute('srcset')).toBe('/banners/exclusive/v1/thumbs/ogrest.webp 480w, /banners/exclusive/v1/ogrest.webp 1920w')
    fireEvent.error(img)
    expect(img.getAttribute('srcset')).toBeNull()
    expect(img.getAttribute('src')).toBe(url)
  })
})
