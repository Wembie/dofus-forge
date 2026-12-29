import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router'
import { BookOpen, CalendarDays, Compass, FolderOpen, Gift, Hammer, Home, Info, Keyboard, Library, Menu, Search, Settings, ShieldCheck, SunMoon, Volume2, Users } from 'lucide-react'
import { toggleTheme } from '@/ui/ThemeToggle.tsx'
import { BrandMark } from '@/ui/BrandMark.tsx'
import { langPathPrefix, langPathRootSegment } from '@/i18n/langPath.ts'
import type { Command } from '@/components/CommandPalette.tsx'
import { toggleSound } from '@/lib/sound.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { safeLazy } from '@/ui/safeLazy.ts'
import { ChunkError } from '@/ui/ChunkError.tsx'
import { WindowLoading } from '@/ui/LoadingStatus.tsx'

// Loaded on first open, then kept mounted so closing still animates. The
// chunk is fetched early when the pointer or focus reaches the button (or the
// menu opens), so the first open no longer waits for the download.
const loadSettings = () => import('@/components/SettingsModal.tsx')
const SettingsModal = safeLazy(loadSettings, m => m.SettingsModal, ChunkError)
const preloadSettings = () => { void loadSettings().catch(() => {}) }
// The palette and the menu sheet are not part of the first paint either: they
// load on first use (pointer/focus on their button prefetches) and then stay
// mounted. Until the palette is loaded the header itself answers Ctrl/Cmd+K
// and the open event (CommandPalette's OPEN_EVENT, also sent by NotFoundPage),
// mounts it, and the mounted copy opens itself once its listeners exist.
const OPEN_PALETTE_EVENT = 'forge:open-palette'
const requestPalette = () => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))
const loadPalette = () => import('@/components/CommandPalette.tsx')
const preloadPalette = () => { void loadPalette().catch(() => {}) }
const CommandPalette = safeLazy(loadPalette, m => {
  const Palette = m.CommandPalette
  if (!Palette) return undefined
  return function OpenedPalette(props: { commands: Command[] }) {
    // Runs after the palette's own effects, so its open listener is in place.
    useEffect(() => { m.openCommandPalette() }, [])
    return <Palette {...props} />
  }
}, ChunkError)
const loadNavSheet = () => import('@/components/SiteNavSheet.tsx')
const preloadNavSheet = () => { void loadNavSheet().catch(() => {}) }
const SiteNavSheet = safeLazy(loadNavSheet, m => m.SiteNavSheet, ChunkError)
// Header extras: if one of their chunks cannot load, that button is left out
// instead of taking the whole page down with it.
const Nothing = () => null
const AuthButton = lazy(() => import('@/features/auth/AuthButton.tsx').then(m => ({ default: m?.AuthButton ?? Nothing })).catch(() => ({ default: Nothing })))
const NotificationBell = lazy(() => import('@/features/notifications/NotificationBell.tsx').then(m => ({ default: m?.NotificationBell ?? Nothing })).catch(() => ({ default: Nothing })))
const CosmeticDropEntry = lazy(() => import('@/features/cosmetics/CosmeticEvents.tsx').then(m => ({ default: m?.CosmeticDropEntry ?? Nothing })).catch(() => ({ default: Nothing })))

/** The site header shared by every page: brand, main destinations as real
 * links (crawlable), all-actions palette, preferences, notifications,
 * account and, on narrow screens, the full menu. The workshop passes its own
 * brand link (reset on click, full build in the href) and its command list. */
export function SiteHeader({ brand, commands, workshop = false }: {
  brand?: ReactNode
  commands?: (openSettings: () => void) => Command[]
  workshop?: boolean
} = {}) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const prefix = langPathPrefix(i18n.language)
  const homePath = `/${langPathRootSegment(i18n.language)}`
  const isAdmin = useAuthStore(s => s.profile?.role === 'admin')
  const at = (segment: string) => new RegExp(`(?:^|/)${segment}(?:/|$)`).test(pathname)
  const [showSettings, setShowSettings] = useState(false)
  const [settingsLoaded, setSettingsLoaded] = useState(false)
  if (showSettings && !settingsLoaded) setSettingsLoaded(true)
  const [showNav, setShowNav] = useState(false)
  const [navLoaded, setNavLoaded] = useState(false)
  if (showNav && !navLoaded) setNavLoaded(true)
  const [paletteLoaded, setPaletteLoaded] = useState(false)
  useEffect(() => {
    if (paletteLoaded) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteLoaded(true)
      }
    }
    const onOpen = () => setPaletteLoaded(true)
    window.addEventListener('keydown', onKey)
    window.addEventListener(OPEN_PALETTE_EVENT, onOpen)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener(OPEN_PALETTE_EVENT, onOpen)
    }
  }, [paletteLoaded])

  // The last field marks links that move to the menu on mid-size screens:
  // 'extra' at 1180px and below, 'late' (Sets) at 940px and below.
  type Tier = 'extra' | 'late'
  const links: [string, string, typeof Compass, Tier?][] = [
    ['explore', 'explore_open', Compass],
    ['community', 'nav_community', Users],
    ['my-builds', 'my_builds', FolderOpen],
    ['sets', 'nav_sets', Library, 'late'],
    ['almanax', 'almanax_nav', CalendarDays, 'extra'],
    ['events', 'events_page_title', Gift, 'extra'],
    ...(isAdmin ? [['admin', 'admin_nav', ShieldCheck, 'extra'] as [string, string, typeof Compass, Tier]] : []),
  ]

  return (
    <header className="site-header">
      <a href="#main-content" className="skip-link">{t('skip_to_main')}</a>
      {/* Persistent brand, not a heading: each page has its own <h1>. */}
      {brand ?? (
        <Link to={homePath} className="site-brand">
          <BrandMark />
          <span className="brand-wordmark">{t('app_title')}</span>
        </Link>
      )}

      <nav className="site-nav" aria-label={t('a11y_main_nav')}>
        <Link to={homePath} aria-current={workshop ? 'page' : undefined}>
          <Hammer size={15} aria-hidden="true" />
          {t('nav_workshop')}
        </Link>
        {links.map(([segment, label, , tier]) => (
          <Link key={segment} to={`/${prefix}${segment}`} aria-current={at(segment) ? 'page' : undefined} className={tier ? `site-nav-${tier}` : undefined}>
            {t(label)}
          </Link>
        ))}
      </nav>

      <div className="site-actions">
        <Suspense fallback={null}><CosmeticDropEntry /></Suspense>
        <button type="button" className="site-icon site-wide" onClick={requestPalette} onPointerEnter={preloadPalette} onFocus={preloadPalette}
          aria-label={`${t('palette_open')} (Ctrl K)`} title={`${t('palette_open')} · Ctrl K`}>
          <Search size={18} />
        </button>
        <button type="button" className="site-icon site-wide" onClick={() => setShowSettings(true)} onPointerEnter={preloadSettings} onFocus={preloadSettings}
          aria-label={t('settings_title')} title={t('settings_title')}>
          <Settings size={18} />
        </button>
        <Suspense fallback={null}><NotificationBell /></Suspense>
        <Suspense fallback={null}><AuthButton /></Suspense>
        <button type="button" className="site-icon site-menu" onClick={() => { preloadSettings(); setShowNav(true) }} onPointerEnter={preloadNavSheet} onFocus={preloadNavSheet} aria-label={t('open_menu')}>
          <Menu size={22} />
        </button>
      </div>

      {paletteLoaded && <Suspense fallback={<WindowLoading />}><CommandPalette
        commands={commands ? [...commands(() => setShowSettings(true)), { key: 'events', label: t('events_page_title'), Icon: Gift, onRun: () => navigate(`/${prefix}events`) }] : [
          { key: 'home',       label: t('app_title'),      Icon: Home,       onRun: () => navigate(homePath) },
          { key: 'explore',    label: t('explore_open'),   Icon: Compass,    onRun: () => navigate(`/${prefix}explore`) },
          { key: 'community', label: t('nav_community'), Icon: Users, onRun: () => navigate(`/${prefix}community`) },
          { key: 'my-builds',  label: t('my_builds'),      Icon: FolderOpen, onRun: () => navigate(`/${prefix}my-builds`) },
          { key: 'sets',       label: t('nav_sets'),       Icon: Library,    onRun: () => navigate(`/${prefix}sets`) },
          { key: 'almanax',    label: t('almanax_nav'),    Icon: CalendarDays, onRun: () => navigate(`/${prefix}almanax`) },
          { key: 'events', label: t('events_page_title'), Icon: Gift, onRun: () => navigate(`/${prefix}events`) },
          { key: 'how-to-use', label: t('nav_how_to_use'), Icon: BookOpen,   onRun: () => navigate(`/${prefix}how-to-use`) },
          { key: 'shortcuts',  label: t('nav_shortcuts'),  Icon: Keyboard,   onRun: () => navigate(`/${prefix}shortcuts`) },
          { key: 'about',      label: t('nav_about'),      Icon: Info,       onRun: () => navigate(`/${prefix}about`) },
          ...(isAdmin ? [{ key: 'admin', label: t('admin_nav'), Icon: ShieldCheck, onRun: () => navigate(`/${prefix}admin`) }] : []),
          { key: 'settings',  label: t('settings_title'), Icon: Settings, onRun: () => setShowSettings(true) },
          { key: 'theme',     label: t('theme_label_dark') + ' / ' + t('theme_label_light'), Icon: SunMoon, onRun: toggleTheme },
          { key: 'sound',     label: t('sound_mute') + ' / ' + t('sound_unmute'), Icon: Volume2, onRun: toggleSound },
        ]}
      /></Suspense>}
      {settingsLoaded && <Suspense fallback={showSettings ? <WindowLoading /> : null}><SettingsModal open={showSettings} onClose={() => setShowSettings(false)} /></Suspense>}
      {navLoaded && <Suspense fallback={showNav ? <WindowLoading /> : null}><SiteNavSheet open={showNav} onClose={() => setShowNav(false)} isAdmin={isAdmin} onSettings={() => setShowSettings(true)} /></Suspense>}
    </header>
  )
}
