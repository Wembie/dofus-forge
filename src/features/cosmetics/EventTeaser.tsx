import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Gift, X } from 'lucide-react'
import { useAuthStore } from '@/store/authStore.ts'
import { requestSignUp } from '@/features/auth/requestSignIn.ts'
import { langPathPrefix } from '@/i18n/langPath.ts'
import { useLangSuggestionStore } from '@/i18n/langSuggestionStore.ts'
import { eventTitle, fetchPublicCosmeticEvents, type CosmeticEvent } from './api.ts'
import { dismissTeaser, dismissedTeasers, readCache, teaserEvent, writeCache } from './eventTeaserState.ts'
import { EventCountdown } from './EventCountdown.tsx'
import { useCosmeticsStore } from './store.ts'
import { useNoticeOn } from '@/lib/noticeSettings.ts'
import './eventTeaser.css'

const START_DELAY_MS = 2500

/**
 * Signed-out visitors never saw limited events: the header gift and the
 * claim popup are for accounts. This small card tells them an event is on,
 * how long it lasts and that an account is needed to claim it.
 */
export function EventTeaser() {
  const { t, i18n } = useTranslation()
  const { pathname } = useLocation()
  const signedOut = useAuthStore(s => !s.loading && !s.session)
  const [event, setEvent] = useState<CosmeticEvent | null>(null)
  const prefix = langPathPrefix(i18n.language)
  const langOffered = useLangSuggestionStore(s => s.open)
  const on = useNoticeOn('events')
  const hidden = !on || langOffered || /\/(events|admin)(\/|$)/.test(pathname)

  useEffect(() => {
    if (!signedOut) { setEvent(null); return }
    let cancelled = false
    // After the page has settled: this is never what the visitor came for.
    const timer = window.setTimeout(() => {
      const show = (events: CosmeticEvent[], elapsedMs = 0) => { if (!cancelled) setEvent(teaserEvent(events, dismissedTeasers(), elapsedMs)) }
      const now = Date.now(), cached = readCache(now)
      if (cached) { show(cached.events, now - cached.at); return }
      fetchPublicCosmeticEvents().then(events => {
        writeCache(events, Date.now())
        // EventCountdown reads the server time relative to this moment.
        useCosmeticsStore.setState(s => s.loadedAt ? s : { loadedAt: performance.now() })
        show(events)
      }).catch(() => { /* an announcement is not worth an error message */ })
    }, START_DELAY_MS)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [signedOut])

  if (!event || !signedOut || hidden) return null
  const name = eventTitle(event, i18n.language)
  const close = () => { dismissTeaser(event.slug); setEvent(null) }
  return (
    <aside className="event-teaser" aria-label={t('event_teaser_label', { name })}>
      <Gift size={18} aria-hidden="true" className="event-teaser-icon" />
      <div className="event-teaser-body">
        <p className="event-teaser-title">{t('event_teaser_title', { name })}</p>
        <EventCountdown event={event} className="event-teaser-countdown" />
        <p className="event-teaser-text">{t('event_teaser_text')}</p>
        <div className="event-teaser-actions">
          <button type="button" className="site-primary" onClick={requestSignUp}>{t('event_teaser_signup')}</button>
          <Link to={`/${prefix}events`}>{t('event_teaser_view')}</Link>
        </div>
      </div>
      <button type="button" className="event-teaser-close" aria-label={t('event_teaser_dismiss')} onClick={close}><X size={16} aria-hidden="true" /></button>
    </aside>
  )
}
