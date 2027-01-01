import { useEffect, useSyncExternalStore } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Gift } from 'lucide-react'
import { SiteHeader } from '@/components/SiteHeader.tsx'
import { SiteFooter } from '@/components/SiteFooter.tsx'
import { useAuthStore } from '@/store/authStore.ts'
import { openCosmeticEvent, useCosmeticsStore } from '@/features/cosmetics/store.ts'
import { langPathPrefix } from '@/i18n/langPath.ts'
import { usePageSeo, type SeoLang } from '@/seo/useSeoMeta.ts'
import { eventAwardedItems, eventTitle, formatEventDates, type CosmeticEvent } from '@/features/cosmetics/api.ts'
import { EventCountdown } from '@/features/cosmetics/EventCountdown.tsx'
import { requestSignIn } from '@/features/auth/requestSignIn.ts'
import '@/features/cosmetics/cosmetics.css'

const FILTERS = ['all', 'available', 'upcoming', 'owned', 'ended'] as const
type Filter = typeof FILTERS[number]
function matches(event: CosmeticEvent, filter: Filter) {
  if (event.hideAfterClaim && event.claimedAt && filter !== 'owned') return false
  return filter === 'all' || (filter === 'owned' ? !!event.claimedAt : filter === 'available' ? event.state === 'active' && !event.claimedAt : filter === 'upcoming' ? event.state === 'scheduled' : event.state === 'ended' && !event.claimedAt)
}
const noSubscription = () => () => {}
const priority = (event: CosmeticEvent) => event.state === 'active' && !event.claimedAt ? 0 : event.state === 'scheduled' ? 1 : event.claimedAt ? 2 : 3
export function EventsPage() {
  const { t, i18n } = useTranslation(), navigate = useNavigate(), [params, setParams] = useSearchParams()
  const userId = useAuthStore(s => s.session?.user.id ?? null), authLoading = useAuthStore(s => s.loading)
  const owner = useCosmeticsStore(s => s.userId), events = useCosmeticsStore(s => s.events), loading = useCosmeticsStore(s => s.loading), failed = useCosmeticsStore(s => s.failed)
  // The prerendered HTML has no query string: the view in the URL applies right after hydration.
  const hydrated = useSyncExternalStore(noSubscription, () => true, () => false)
  const filter = hydrated && FILTERS.includes(params.get('view') as Filter) ? params.get('view') as Filter : 'all'
  const visible = owner === userId ? events.filter(event => matches(event, filter)).sort((a, b) => priority(a) - priority(b) || (a.state === 'scheduled' && b.state === 'scheduled' ? Date.parse(a.startsAt) - Date.parse(b.startsAt) : Date.parse(b.startsAt) - Date.parse(a.startsAt))) : []
  const prefix = langPathPrefix(i18n.language)
  usePageSeo(i18n.language.slice(0, 2) as SeoLang, 'events', { title: `${t('events_page_title')} · Dofus Forge`, description: t('events_page_intro') })
  useEffect(() => { if (!authLoading) void useCosmeticsStore.getState().refresh(userId) }, [userId, authLoading])
  return <div className="min-h-screen bg-forge-bg text-forge-text flex flex-col"><SiteHeader /><main id="main-content" className="events-page flex-1">
    <header className="events-heading"><p className="account-eyebrow"><Gift size={15} aria-hidden="true" />{t('events_eyebrow')}</p><h1>{t('events_page_title')}</h1><p>{t('events_page_intro')}</p></header>
    <nav className="events-filters" aria-label={t('events_filter_label')}>{FILTERS.map(value => <button key={value} type="button" aria-current={filter === value ? 'page' : undefined} onClick={() => setParams(value === 'all' ? {} : { view: value }, { replace: true, preventScrollReset: true })}>{t(`events_filter_${value}`)}<small>{owner === userId ? events.filter(event => matches(event, value)).length : 0}</small></button>)}</nav>
    {authLoading || (owner !== userId || loading) && !events.length ? <p className="events-state" role="status">{t('events_loading')}</p> : failed ? <div className="events-state" role="alert"><p>{t('events_load_error')}</p><button type="button" onClick={() => void useCosmeticsStore.getState().refresh(userId, true)}>{t('cosmetic_admin_refresh')}</button></div> : filter === 'owned' && !userId ? <div className="events-state"><p>{t('events_signin_hint')}</p><button type="button" className="site-primary" onClick={requestSignIn}>{t('auth_signin_btn')}</button></div> : visible.length ? <div className="cosmetic-event-list">{visible.map(event => <CollectionEvent key={event.slug} event={event} onCustomize={slug => navigate(`/${prefix}account${slug ? `?cosmetic=${encodeURIComponent(slug)}` : ''}#appearance`)} />)}</div> : <p className="events-state">{t('events_empty')}</p>}
  </main><SiteFooter /></div>
}

function CollectionEvent({ event, onCustomize }: { event: CosmeticEvent; onCustomize: (slug?: string) => void }) {
  const { t, i18n } = useTranslation(), dates = formatEventDates(event, i18n.language)
  const items = event.claimedAt ? eventAwardedItems(event) : event.items
  const portrait = items.find(i => i.kind === 'avatar'), banner = items.find(i => i.kind === 'banner')
  return <article className="cosmetic-event-card">
    {banner && <button type="button" className="cosmetic-event-art" aria-label={t('events_preview_named', { name: eventTitle(event, i18n.language) })} onClick={() => openCosmeticEvent(event.slug)}><img className="cosmetic-event-banner" src={banner.assetPath} alt="" width={1920} height={640} loading="lazy" /></button>}
    <div><h2>{eventTitle(event, i18n.language)}</h2><p>{t(event.claimedAt ? 'cosmetic_collected' : `cosmetic_${event.state}`)}</p><small>{event.endsAt ? t('cosmetic_drop_window', dates) : t('cosmetic_drop_permanent')}</small>{!event.claimedAt && <EventCountdown event={event} />}
      <button type="button" className="account-button" onClick={() => event.claimedAt ? onCustomize(portrait?.appearanceSlug ?? undefined) : openCosmeticEvent(event.slug)}>{t(event.claimedAt ? 'cosmetic_customize' : event.state === 'active' ? 'cosmetic_claim_short' : 'cosmetic_preview')}<ArrowRight size={15} aria-hidden="true" /></button>
    </div>
  </article>
}

export default EventsPage
