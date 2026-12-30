import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import decode, { init } from '@jsquash/webp/decode.js'
import { cardText } from '../cardText.ts'
import { profileAvatarPath, profileBannerPath, profileCardInput, profileCardKey, profileCardVersion, profileFramePath, renderProfileSvg } from '../ogProfile.ts'
import { BUILD_CARDS_PREFIX } from '../ogRender.ts'
import type { ProfileMeta } from '../supabase.ts'

const root = join(__dirname, '..', '..', '..')
const es = JSON.parse(readFileSync(join(root, 'public/locales/es/translation.json'), 'utf8'))

const profile: ProfileMeta = {
  id: 'u1', username: 'wembie', display_name: 'Juan', bio: '⚒️ Creador de Dofus Forge', avatar_url: '/avatars/classes/v1/cra-f.webp', banner_url: '/banners/locations/v1/astrub.webp',
  exclusive_avatar_slug: null, exclusive_banner_slug: null, frame_mode: 'auto', cosmetic_frame_id: null, cosmetic_frame_path: null,
  followers_count: 5, login_streak_best: 16, build_count: 17, like_count: 3, rank: { name: 'Owner', color: '#FF0000' },
}

describe('profile card pictures', () => {
  it('draws only our own avatar and banner files, and an exclusive one wins', () => {
    expect(profileAvatarPath(profile)).toBe('/avatars/classes/v1/cra-f.webp')
    expect(profileBannerPath(profile)).toBe('/banners/locations/v1/astrub.webp')
    expect(profileAvatarPath({ ...profile, exclusive_avatar_slug: 'bakara_tipsy' })).toBe('/avatars/exclusive/v1/bakara-tipsy.webp')
    expect(profileBannerPath({ ...profile, exclusive_banner_slug: 'dathura' })).toBe('/banners/exclusive/v1/dathura.webp')
    for (const url of ['https://evil.example/a.webp', '/avatars/classes/v1/../../secret.webp', '//evil.example/avatars/classes/v1/cra-f.webp']) {
      expect(profileAvatarPath({ ...profile, avatar_url: url })).toBeNull()
      expect(profileBannerPath({ ...profile, banner_url: url })).toBeNull()
    }
    expect(profileAvatarPath({ ...profile, exclusive_avatar_slug: '../x' })).toBe('/avatars/classes/v1/cra-f.webp')
  })

  it('every exclusive reward and frame it can point at exists', () => {
    for (const dir of ['avatars/exclusive/v1', 'banners/exclusive/v1']) expect(existsSync(join(root, 'public', dir, 'dathura.webp'))).toBe(true)
    for (const days of [7, 30, 100, 365]) expect(existsSync(join(root, 'public', profileFramePath({ ...profile, login_streak_best: days })!))).toBe(true)
    const migrations = join(root, 'supabase/migrations')
    const registered = new Set(readdirSync(migrations).flatMap(f => readFileSync(join(migrations, f), 'utf8').match(/(?<=')\/frames\/v1\/[^']+(?=')/g) ?? []))
    expect(registered).toContain('/frames/v1/frame-main-cra.svg')
    for (const path of registered) {
      expect(profileFramePath({ ...profile, frame_mode: 'custom', cosmetic_frame_path: path })).toBe(path)
      expect(existsSync(join(root, 'public', path)), path).toBe(true)
    }
  })

  it('picks the frame the profile page shows', () => {
    expect(profileFramePath({ ...profile, login_streak_best: 6 })).toBeNull()
    expect(profileFramePath({ ...profile, login_streak_best: 16 })).toBe('/frames/v1/frame-bronze.svg')
    expect(profileFramePath({ ...profile, login_streak_best: 400 })).toBe('/frames/v1/frame-ancestral.svg')
    expect(profileFramePath({ ...profile, frame_mode: 'none', login_streak_best: 400 })).toBeNull()
    expect(profileFramePath({ ...profile, frame_mode: 'custom', cosmetic_frame_path: '/frames/v1/frame-gold.svg' })).toBe('/frames/v1/frame-gold.svg')
    for (const path of [null, 'https://evil.example/frame.svg', '//evil.example/frames/v1/a.svg', '/frames/v1/../../x.svg']) {
      expect(profileFramePath({ ...profile, frame_mode: 'custom', cosmetic_frame_path: path })).toBeNull()
    }
  })
})

describe('profile card text', () => {
  it('drops emoji the card fonts cannot draw, keeps accents, and shortens long text', () => {
    expect(cardText('⚒️ Creador 🇨🇴 de  Dofus\nForge 👨‍👩‍👧', 80)).toBe('Creador de Dofus Forge')
    expect(cardText('Pregúntame sobre forjamagia', 80)).toBe('Pregúntame sobre forjamagia')
    expect(cardText('a'.repeat(100), 10)).toBe(`${'a'.repeat(9)}…`)
    expect(cardText('Iop 👍🏽 200', 80)).toBe('Iop 200')
    expect(cardText(null, 10)).toBe('')
  })

  it('shows the display name, falls back to the username, and labels the counts in the page language', () => {
    const card = profileCardInput(profile, 'es', es)
    expect(card).toMatchObject({ name: 'Juan', username: 'wembie', bio: 'Creador de Dofus Forge', url: 'dofusforge.com/es/u/wembie', kicker: es.profile_card_kicker, rank: { name: 'Owner', color: '#FF0000' } })
    expect(card.stats).toEqual([
      { label: es.profile_public_builds, value: 17 },
      { label: es.profile_likes_received, value: 3 },
      { label: es.auth_stat_followers, value: 5 },
      { label: es.profile_card_streak, value: 16 },
    ])
    expect(profileCardInput({ ...profile, display_name: '  🔥 ' }, 'en', es).name).toBe('wembie')
    expect(profileCardInput({ ...profile, rank: { name: 'X', color: 'red;x' } }, 'en', es).rank).toBeNull()
  })

  it('every language has the card labels', () => {
    for (const lang of ['en', 'es', 'fr', 'pt']) {
      const t = JSON.parse(readFileSync(join(root, `public/locales/${lang}/translation.json`), 'utf8'))
      for (const key of ['profile_card_kicker', 'profile_card_streak', 'profile_public_builds', 'profile_likes_received', 'auth_stat_followers']) expect(t[key], `${lang} ${key}`).toBeTruthy()
    }
  })
})

describe('profile card version and storage', () => {
  it('changes with anything the card draws, and only then', () => {
    const v = profileCardVersion(profileCardInput(profile, 'es', es))
    expect(profileCardVersion(profileCardInput({ ...profile }, 'es', es))).toBe(v)
    expect(profileCardVersion(profileCardInput({ ...profile, build_count: 18 }, 'es', es))).not.toBe(v)
    expect(profileCardVersion(profileCardInput({ ...profile, banner_url: null }, 'es', es))).not.toBe(v)
    expect(profileCardVersion(profileCardInput({ ...profile, id: 'other' }, 'es', es))).toBe(v)
  })

  it('stores a card under the expiring build-card prefix', () => {
    expect(profileCardKey('wembie', 'fr', 'abc')).toBe(`${BUILD_CARDS_PREFIX}u/wembie/fr-abc.png`)
  })
})

describe('renderProfileSvg', () => {
  it('draws the avatar and banner as PNG and the frame, with the real fonts', async () => {
    await (init as unknown as (m: WebAssembly.Module) => Promise<void>)(await WebAssembly.compile(readFileSync(join(root, 'node_modules/@jsquash/webp/codec/dec/webp_dec.wasm'))))
    const types: Record<string, string> = { png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml' }
    const assets = {
      fetch: async (req: Request) => {
        const file = join(root, 'public', new URL(req.url).pathname)
        return existsSync(file) ? new Response(readFileSync(file), { headers: { 'content-type': types[file.split('.').pop()!] } }) : new Response('no', { status: 404 })
      },
    } as unknown as Fetcher
    const font = (name: string) => { const b = readFileSync(join(root, 'src/worker/fonts', name)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }
    const fonts = [
      { name: 'BarlowCondensed', data: font('BarlowCondensed-SemiBold.ttf'), weight: 600 as const, style: 'normal' as const },
      { name: 'Alegreya', data: font('Alegreya-SemiBold.ttf'), weight: 700 as const, style: 'normal' as const },
      { name: 'SourceSans3', data: font('SourceSans3-Regular.ttf'), weight: 400 as const, style: 'normal' as const },
      { name: 'IBMPlexMono', data: font('IBMPlexMono-Medium.ttf'), weight: 700 as const, style: 'normal' as const },
    ]
    const svg = await renderProfileSvg({ assets, origin: 'https://dofusforge.com', fonts, decodeWebp: b => decode(b) }, profileCardInput(profile, 'es', es), 'es')
    expect(svg).toMatch(/^<svg[^>]*width="1200"[^>]*height="630"/)
    expect(svg.match(/data:image\/png;base64/g)?.length).toBeGreaterThanOrEqual(3) // avatar, banner, logo
    expect(svg).toContain('data:image/svg+xml') // the bronze frame
    expect(svg).not.toContain('image/webp')
  }, 20_000)
})
