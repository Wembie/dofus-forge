import { PROFILE_BANNERS } from './profileBanners.ts'

export const PROFILE_BANNER_GROUPS = [
  { id: 'cities', locations: ['bonta', 'brakmar', 'astrub', 'incarnam', 'amakna', 'sufokia', 'pandala', 'frigost', 'sarakech', 'albuera', 'amakna-castle', 'akwadala', 'feudala', 'terrdala', 'aerdala', 'bwork-village', 'zoth-village', 'buried-village', 'kanig-village', 'crocuzko', 'dopple-village', 'breeders-village'] },
  { id: 'nature', locations: ['otomai', 'tainela', 'koalaks', 'abraknid', 'nimotopia', 'evil-forest', 'cania-lake', 'mount-torrid', 'petrified-forest'] },
  { id: 'dimensions', locations: ['anutropia', 'sramvil', 'zurcalia', 'xelorium', 'obscure-dimension', 'king-nidas-palace', 'vortex-eye'] },
  { id: 'islands', locations: ['moon', 'wabbits', 'vulkania', 'osavora', 'nawidad', 'pazcuak', 'castaway-island', 'grobe', 'kefriho'] },
  { id: 'adventures', locations: ['minotoror', 'saharach', 'ereboria', 'dragocerdo', 'trool-fair', 'dragoeuf', 'gisgoul', 'kontatras-castle', 'merkator', 'dramak', 'master-crow-library', 'giant-kralove', 'dantinea-palace', 'solar-tower', 'tortured-cemetery', 'bworker-cave', 'kimbo-canopy', 'tynril-lab', 'ougah-temple', 'royalmouth-greenhouse', 'obsidemon-hypogeum', 'bethel-tower', 'torkelonia-sanctuary', 'royal-gobball-court', 'royal-tofu-house', 'sandcastle', 'soft-oak-clearing', 'silf-rasboul-gully', 'otomai-ark', 'skeunk-hideout', 'wreck-of-the-hesperus', 'royal-pingwin-excavation', 'snowfoux-den', 'korriander-lair', 'celestial-bearbarian-anteroom', 'count-harebourg-dungeon', 'missiz-freezz-forgefrost', 'nileza-laboratory', 'klime-private-suites', 'sylargh-carrier', 'shogun-tofugawa-tomb'] },
] as const

const latestLocations = new Set<string>(['royal-gobball-court', 'royal-tofu-house', 'sandcastle', 'soft-oak-clearing', 'silf-rasboul-gully', 'otomai-ark', 'skeunk-hideout', 'wreck-of-the-hesperus', 'royal-pingwin-excavation', 'snowfoux-den', 'korriander-lair', 'celestial-bearbarian-anteroom', 'count-harebourg-dungeon', 'missiz-freezz-forgefrost', 'nileza-laboratory', 'klime-private-suites', 'sylargh-carrier', 'king-nidas-palace', 'vortex-eye', 'shogun-tofugawa-tomb'])

export const PROFILE_BANNER_OPTIONS = PROFILE_BANNERS.map(b => ({
  ...b,
  category: PROFILE_BANNER_GROUPS.find(group => (group.locations as readonly string[]).includes(b.id))!.id,
  isNew: latestLocations.has(b.id),
}))
