import satori from 'satori'
import { PREVIEW_COLORS as P, VISUAL_REVISION } from '../data/visual.ts'
import { getTranslation, toDataUri, type Lang } from './data.ts'
import type { OgFont } from './ogImage.ts'
import { BUILD_CARDS_PREFIX } from './ogRender.ts'
import type { ProfileMeta } from './supabase.ts'
import { webpToPngDataUri, type WebpDecoder } from './webp.ts'

// Share card for a public profile (/og/<lang>/u/<username>.png): banner,
// avatar in its frame, name, bio and the same public counts the profile page
// shows. Same look as the build/set cards (void background, gold Alegreya).

const C = { void: P.bg, panel: P.surface, edge: P.border, edgeS: P.borderStrong, gold: P.accent, ink: P.text, muted: P.muted }
const LOGO_PATH = '/brand/mark-256.png'
const AVATAR = 196
// The frame art is drawn 10% past the avatar on every side, like the page.
const FRAME_SIZE = Math.round(AVATAR * 1.2)
const BANNER_H = 280

// Mirrors the app's checks (classAvatars/profileBanners/exclusiveAppearance,
// cosmetics/frames): only our own static files, never a URL from the row.
const CLASS_AVATAR = /^\/avatars\/classes\/v[1-9][0-9]*\/[a-z][a-z0-9-]*-(m|f)\.webp$/
const LOCATION_BANNER = /^\/banners\/locations\/v[1-9][0-9]*\/[a-z][a-z0-9-]*\.webp$/
const FRAME = /^\/frames\/v1\/[a-z][a-z0-9-]*\.(svg|png|webp)$/
const SLUG = /^[a-z][a-z0-9_]{0,59}$/
const STREAK_FRAMES: [number, string][] = [[365, 'frame-ancestral'], [100, 'frame-gold'], [30, 'frame-silver'], [7, 'frame-bronze']]

export type ProfileCardInput = {
  name: string
  username: string
  bio: string
  avatarPath: string | null
  bannerPath: string | null
  framePath: string | null
  rank: { name: string; color: string } | null
  stats: { label: string; value: number }[]
  kicker: string
  url: string
}

function el(type: string, props: Record<string, unknown> = {}, children?: unknown) {
  return { type, props: children === undefined ? props : { ...props, children } }
}

/** Text the card's fonts can draw: no emoji (they'd come out as empty boxes), one line, at most `max` characters. */
export function cardText(text: string | null | undefined, max: number): string {
  const clean = (text ?? '')
    .replace(/\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]|\u{FE0E}|\u{FE0F}|\u{200D}|\u{20E3}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean
}

export function profileAvatarPath(p: Pick<ProfileMeta, 'avatar_url' | 'exclusive_avatar_slug'>): string | null {
  if (p.exclusive_avatar_slug && SLUG.test(p.exclusive_avatar_slug)) return `/avatars/exclusive/v1/${p.exclusive_avatar_slug.replace(/_/g, '-')}.webp`
  return p.avatar_url && CLASS_AVATAR.test(p.avatar_url) ? p.avatar_url : null
}

export function profileBannerPath(p: Pick<ProfileMeta, 'banner_url' | 'exclusive_banner_slug'>): string | null {
  if (p.exclusive_banner_slug && SLUG.test(p.exclusive_banner_slug)) return `/banners/exclusive/v1/${p.exclusive_banner_slug.replace(/_/g, '-')}.webp`
  return p.banner_url && LOCATION_BANNER.test(p.banner_url) ? p.banner_url : null
}

/** The frame the profile page draws: none, the chosen cosmetic, or the one the best streak earned. */
export function profileFramePath(p: Pick<ProfileMeta, 'frame_mode' | 'cosmetic_frame_path' | 'login_streak_best'>): string | null {
  const mode = p.frame_mode ?? 'auto'
  if (mode === 'none') return null
  if (mode === 'custom') return p.cosmetic_frame_path && FRAME.test(p.cosmetic_frame_path) ? p.cosmetic_frame_path : null
  const file = STREAK_FRAMES.find(([days]) => p.login_streak_best >= days)?.[1]
  return file ? `/frames/v1/${file}.svg` : null
}

export function profileCardInput(p: ProfileMeta, lang: Lang, translation: Record<string, string>): ProfileCardInput {
  const t = (key: string) => translation[key] ?? key
  const rank = p.rank && /^#[0-9a-f]{6}$/i.test(p.rank.color) ? { name: cardText(p.rank.name, 24), color: p.rank.color } : null
  return {
    name: cardText(p.display_name, 32) || p.username,
    username: p.username,
    bio: cardText(p.bio, 90),
    avatarPath: profileAvatarPath(p),
    bannerPath: profileBannerPath(p),
    framePath: profileFramePath(p),
    rank: rank?.name ? rank : null,
    stats: [
      { label: t('profile_public_builds'), value: p.build_count },
      { label: t('profile_likes_received'), value: p.like_count },
      { label: t('auth_stat_followers'), value: p.followers_count },
      { label: t('profile_card_streak'), value: p.login_streak_best },
    ],
    kicker: t('profile_card_kicker'),
    url: `dofusforge.com${lang === 'en' ? '' : `/${lang}`}/u/${p.username}`,
  }
}

/**
 * Changes whenever anything the card draws changes (the profile's own
 * updated_at misses new builds, likes and followers): part of the image URL
 * and of its stored key, so a preview never shows stale counts for long.
 */
export function profileCardVersion(input: ProfileCardInput): string {
  let h = 0x811c9dc5
  for (const ch of `${VISUAL_REVISION}\n${JSON.stringify(input)}`) {
    h ^= ch.codePointAt(0)!
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(36)
}

/**
 * Stored under the build cards' prefix on purpose: its lifecycle rule
 * (60 days, docs/security/CLOUDFLARE_HARDENING.md) clears the versions a
 * profile leaves behind each time its counts change. A username can't look
 * like a build id, so the two never collide.
 */
export const profileCardKey = (username: string, lang: Lang, version: string) =>
  `${BUILD_CARDS_PREFIX}u/${username}/${lang}-${version}.png`

const group = (n: number, lang: Lang) => new Intl.NumberFormat(lang).format(n)

function profileTree(d: ProfileCardInput, img: { avatar?: string; banner?: string; frame?: string; logo?: string }, lang: Lang) {
  const banner = el('div', { style: { position: 'absolute', top: 0, left: 0, width: 1200, height: BANNER_H, display: 'flex' } }, [
    ...(img.banner ? [el('img', { src: img.banner, width: 1200, height: BANNER_H, style: { position: 'absolute', top: 0, left: 0 } })] : []),
    // Fades the banner into the card so the name below always reads on void.
    el('div', {
      style: {
        position: 'absolute', top: 0, left: 0, width: 1200, height: BANNER_H, display: 'flex',
        backgroundImage: img.banner
          ? `linear-gradient(180deg, rgba(17,22,21,0.35) 0%, rgba(17,22,21,0.55) 55%, ${C.void} 100%)`
          : `linear-gradient(180deg, ${C.panel} 0%, ${C.void} 100%)`,
      },
    }),
  ])

  const brand = el('div', { style: { display: 'flex', alignItems: 'center', gap: 14, padding: '8px 18px 8px 10px', borderRadius: 999, background: 'rgba(17,22,21,0.78)', border: `1px solid ${C.edge}` } }, [
    ...(img.logo ? [el('img', { src: img.logo, width: 40, height: 40 })] : []),
    el('div', { style: { display: 'flex', fontFamily: 'BarlowCondensed', fontWeight: 600, fontSize: 26, color: C.gold, letterSpacing: 2 } }, 'DOFUS FORGE'),
    el('div', { style: { display: 'flex', width: 1, height: 24, background: C.edgeS, margin: '0 4px' } }),
    el('div', { style: { display: 'flex', fontSize: 17, color: C.muted, letterSpacing: 3, textTransform: 'uppercase' } }, d.kicker),
  ])

  const avatar = el('div', { style: { display: 'flex', position: 'relative', width: AVATAR, height: AVATAR, flexShrink: 0 } }, [
    el('div', {
      style: {
        display: 'flex', width: AVATAR, height: AVATAR, borderRadius: AVATAR, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
        background: C.panel, border: `4px solid ${C.void}`,
      },
    }, img.avatar
      ? [el('img', { src: img.avatar, width: AVATAR - 8, height: AVATAR - 8 })]
      : [el('div', { style: { display: 'flex', fontFamily: 'Alegreya', fontSize: 96, color: C.gold } }, d.name.slice(0, 1).toUpperCase())]),
    ...(img.frame ? [el('img', { src: img.frame, width: FRAME_SIZE, height: FRAME_SIZE, style: { position: 'absolute', top: (AVATAR - FRAME_SIZE) / 2, left: (AVATAR - FRAME_SIZE) / 2 } })] : []),
  ])

  const identity = el('div', { style: { display: 'flex', flexDirection: 'column', flex: 1, marginLeft: 36, paddingBottom: 8 } }, [
    el('div', { style: { display: 'flex', fontFamily: 'Alegreya', fontSize: d.name.length > 22 ? 52 : 66, color: C.gold, lineHeight: 1.05 } }, d.name),
    el('div', { style: { display: 'flex', alignItems: 'center', gap: 14, marginTop: 8 } }, [
      el('div', { style: { display: 'flex', fontSize: 26, color: C.muted } }, `@${d.username}`),
      ...(d.rank ? [el('div', { style: { display: 'flex', padding: '3px 14px', borderRadius: 999, fontSize: 18, fontWeight: 700, color: d.rank.color, border: `1.5px solid ${d.rank.color}` } }, d.rank.name)] : []),
    ]),
  ])

  const stats = el('div', { style: { display: 'flex', gap: 14, marginTop: 26 } }, d.stats.map(s => el('div', {
    style: { display: 'flex', flexDirection: 'column', flex: 1, padding: '14px 20px', borderRadius: 14, background: C.panel, border: `1px solid ${C.edge}` },
  }, [
    el('div', { style: { display: 'flex', fontFamily: 'IBMPlexMono', fontSize: 38, color: C.gold } }, group(s.value, lang)),
    el('div', { style: { display: 'flex', fontSize: 17, color: C.muted, letterSpacing: 1.5, textTransform: 'uppercase', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden' } }, s.label),
  ])))

  return el('div', {
    style: { width: 1200, height: 630, display: 'flex', position: 'relative', background: C.void, fontFamily: 'SourceSans3', color: C.ink, border: `1px solid ${C.edge}` },
  }, [
    banner,
    el('div', { style: { display: 'flex', flexDirection: 'column', width: 1200, height: 630, padding: '36px 56px 30px', position: 'relative' } }, [
      el('div', { style: { display: 'flex' } }, [brand]),
      el('div', { style: { display: 'flex', alignItems: 'flex-end', marginTop: 74 } }, [avatar, identity]),
      el('div', { style: { display: 'flex', fontSize: 25, color: d.bio ? C.ink : C.muted, marginTop: 18, height: 34, overflow: 'hidden' } }, d.bio || ' '),
      stats,
      el('div', { style: { display: 'flex', marginTop: 'auto', alignItems: 'center', justifyContent: 'space-between' } }, [
        el('div', { style: { display: 'flex', fontSize: 22, fontWeight: 700, color: C.gold, letterSpacing: 1 } }, d.url),
        el('div', { style: { display: 'flex', fontSize: 16, color: C.muted } }, 'Dofus 3'),
      ]),
    ]),
  ])
}

export type ProfileSources = { assets: Fetcher; origin: string; fonts: OgFont[]; decodeWebp: WebpDecoder }

async function webpUri(src: ProfileSources, path: string | null, width: number, height: number): Promise<string | undefined> {
  if (!path) return undefined
  try {
    const res = await src.assets.fetch(new Request(`${src.origin}${path}`))
    if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) return undefined
    return await webpToPngDataUri(await res.arrayBuffer(), width, height, src.decodeWebp)
  } catch {
    // A missing or broken picture leaves its spot empty; the card still renders.
    return undefined
  }
}

export async function renderProfileSvg(src: ProfileSources, input: ProfileCardInput, lang: Lang): Promise<string> {
  const [avatar, banner, frame, logo] = await Promise.all([
    webpUri(src, input.avatarPath, AVATAR - 8, AVATAR - 8),
    webpUri(src, input.bannerPath, 1200, BANNER_H),
    input.framePath?.endsWith('.webp') ? webpUri(src, input.framePath, FRAME_SIZE, FRAME_SIZE)
      : input.framePath ? toDataUri(src.assets, src.origin, input.framePath) : undefined,
    toDataUri(src.assets, src.origin, LOGO_PATH),
  ])
  return satori(profileTree(input, { avatar, banner, frame, logo }, lang) as never, {
    width: 1200, height: 630, fonts: src.fonts.map(f => ({ name: f.name, data: f.data, weight: f.weight, style: f.style })),
  })
}

export async function profileCardFor(src: Pick<ProfileSources, 'assets' | 'origin'>, lang: Lang, profile: ProfileMeta): Promise<ProfileCardInput> {
  return profileCardInput(profile, lang, await getTranslation(src.assets, src.origin, lang))
}
