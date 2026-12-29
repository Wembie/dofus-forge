import type { SyntheticEvent } from 'react'

const locations = ['bonta', 'brakmar', 'astrub', 'incarnam', 'amakna', 'sufokia', 'pandala', 'frigost', 'anutropia', 'sramvil', 'zurcalia', 'xelorium', 'moon', 'wabbits', 'otomai', 'vulkania', 'tainela', 'koalaks', 'abraknid', 'minotoror', 'osavora', 'saharach', 'sarakech', 'albuera', 'ereboria', 'nawidad', 'pazcuak', 'dragocerdo', 'amakna-castle', 'trool-fair', 'dragoeuf', 'nimotopia', 'akwadala', 'feudala', 'terrdala', 'aerdala', 'evil-forest', 'cania-lake', 'gisgoul', 'bwork-village', 'zoth-village', 'mount-torrid', 'buried-village', 'castaway-island', 'kontatras-castle', 'grobe', 'kefriho', 'petrified-forest', 'kanig-village', 'merkator', 'dramak', 'obscure-dimension', 'crocuzko', 'master-crow-library', 'giant-kralove', 'dopple-village', 'breeders-village', 'dantinea-palace', 'solar-tower', 'tortured-cemetery', 'bworker-cave', 'kimbo-canopy', 'tynril-lab', 'ougah-temple', 'royalmouth-greenhouse', 'obsidemon-hypogeum', 'bethel-tower', 'torkelonia-sanctuary', 'royal-gobball-court', 'royal-tofu-house', 'sandcastle', 'soft-oak-clearing', 'silf-rasboul-gully', 'otomai-ark', 'skeunk-hideout', 'wreck-of-the-hesperus', 'royal-pingwin-excavation', 'snowfoux-den', 'korriander-lair', 'celestial-bearbarian-anteroom', 'count-harebourg-dungeon', 'missiz-freezz-forgefrost', 'nileza-laboratory', 'klime-private-suites', 'sylargh-carrier', 'king-nidas-palace', 'vortex-eye', 'shogun-tofugawa-tomb'] as const

export const PROFILE_BANNERS = locations.map(id => ({
  id,
  url: `${import.meta.env.BASE_URL}banners/locations/v1/${id}.webp`,
}))

const urls = new Set(PROFILE_BANNERS.map(b => b.url))

export function isProfileBannerUrl(url: string | null | undefined): url is string {
  return !!url && urls.has(url)
}

const BANNER_FILE = /^(.*\/banners\/(?:locations|exclusive)\/v1)\/([a-z0-9-]+\.webp)$/

export function bannerThumbUrl(url: string): string {
  const m = BANNER_FILE.exec(url)
  return m ? `${m[1]}/thumbs/${m[2]}` : url
}

export function bannerImageProps(url: string, sizes: string) {
  const thumb = bannerThumbUrl(url)
  if (thumb === url) return { src: url }
  // A banner added later (an event cosmetic) may ship before its thumbnail: fall back to the full art.
  const onError = (e: SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget
    if (img.getAttribute('src') === url) return
    img.removeAttribute('srcset')
    img.src = url
  }
  return { src: thumb, srcSet: `${thumb} 480w, ${url} 1920w`, sizes, onError }
}
