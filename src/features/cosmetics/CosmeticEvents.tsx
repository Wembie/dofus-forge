import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Gift } from 'lucide-react'
import { useAuthStore } from '@/store/authStore.ts'
import { eventTitle } from './api.ts'
import { DropModal } from './DropModal.tsx'
import { OPEN_COSMETIC_EVENT, openCosmeticEvent, useCosmeticsStore } from './store.ts'
import './cosmetics.css'

function dismissalKey(user: string | null, event: string) { return `df:cosmetic-drop:${event}:${user ?? 'guest'}` }
function dismissed(user: string | null, event: string) {
  try { return sessionStorage.getItem(dismissalKey(user, event)) === 'dismissed' } catch { return false }
}
function rememberDismissed(user: string | null, event: string) {
  try { sessionStorage.setItem(dismissalKey(user, event), 'dismissed') } catch { /* Optional tab-local dismissal. */ }
}
export function CosmeticDropEntry() {
  const { t, i18n } = useTranslation()
  const events = useCosmeticsStore(s => s.events)
  const owner = useCosmeticsStore(s => s.userId), userId = useAuthStore(s => s.session?.user.id ?? null)
  const event = events.find(e => e.state === 'active' && !e.claimedAt && e.popupMode !== 'none')
  return event && userId && owner === userId ? <button type="button" className="site-icon cosmetic-drop-entry" aria-label={t('cosmetic_open_drop', { name: eventTitle(event, i18n.language) })} title={eventTitle(event, i18n.language)} onClick={() => openCosmeticEvent(event.slug)}><Gift size={18} aria-hidden="true" /><span /></button> : null
}

export function CosmeticEvents() {
  const userId = useAuthStore(s => s.session?.user.id ?? null), authLoading = useAuthStore(s => s.loading)
  const events = useCosmeticsStore(s => s.events), failed = useCosmeticsStore(s => s.failed), loadedAt = useCosmeticsStore(s => s.loadedAt)
  const [requested, setRequested] = useState<string | null>(null), [visible, setVisible] = useState<string | null>(null)
  // Drops are for accounts: anonymous visitors don't poll for them (nor load
  // the Supabase client on every page for it). /events still lists them.
  useEffect(() => {
    if (authLoading || !userId) return
    setVisible(null); setRequested(null)
    void useCosmeticsStore.getState().refresh(userId)
    const refresh = () => { if (document.visibilityState === 'visible') void useCosmeticsStore.getState().refreshIfStale(userId) }
    window.addEventListener('focus', refresh); window.addEventListener('online', refresh); document.addEventListener('visibilitychange', refresh)
    return () => { window.removeEventListener('focus', refresh); window.removeEventListener('online', refresh); document.removeEventListener('visibilitychange', refresh) }
  }, [userId, authLoading])
  useEffect(() => {
    if (!loadedAt || authLoading || !userId) return
    const elapsed = Math.max(0, performance.now() - loadedAt)
    const transitions = events.flatMap(e => [Date.parse(e.startsAt), ...(e.endsAt ? [Date.parse(e.endsAt)] : [])].map(at => at - Date.parse(e.serverNow) - elapsed)).filter(ms => ms > 0)
    const delay = Math.max(1000, Math.min(3_600_000, ...transitions.map(ms => ms + 100)))
    const timer = window.setTimeout(() => { void useCosmeticsStore.getState().refresh(userId) }, delay)
    return () => clearTimeout(timer)
  }, [events, loadedAt, userId, authLoading])
  useEffect(() => {
    if (!failed || authLoading || !userId) return
    const timer = window.setTimeout(() => { void useCosmeticsStore.getState().refresh(userId) }, 60_000)
    return () => clearTimeout(timer)
  }, [failed, userId, authLoading])
  useEffect(() => {
    const request = (event: Event) => { const slug = (event as CustomEvent<unknown>).detail; if (typeof slug === 'string' && events.some(e => e.slug === slug)) setRequested(slug) }
    window.addEventListener(OPEN_COSMETIC_EVENT, request)
    return () => window.removeEventListener(OPEN_COSMETIC_EVENT, request)
  }, [events])
  useEffect(() => {
    if (!userId || authLoading || failed || visible || useCosmeticsStore.getState().userId !== userId) return
    const event = events.find(e => e.state === 'active' && !e.claimedAt && (!e.popupMode || e.popupMode === 'auto') && !dismissed(userId, e.slug))
    if (event) setRequested(event.slug)
  }, [events, userId, authLoading, failed, visible])
  useEffect(() => {
    if (!requested || visible) return
    // A one-second check instead of watching every DOM change on the page while
    // another dialog (any kind, not only <Modal>) stays open.
    const attempt = () => { if (!document.querySelector('[role="dialog"]')) { setVisible(requested); setRequested(null) } }
    const timer = window.setTimeout(attempt, 0), poll = window.setInterval(attempt, 1000)
    return () => { clearTimeout(timer); clearInterval(poll) }
  }, [requested, visible])
  const event = events.find(e => e.slug === visible)
  return event && useCosmeticsStore.getState().userId === userId ? <DropModal key={`${userId}:${event.slug}`} event={event} onClose={() => { rememberDismissed(userId, event.slug); setVisible(null) }} /> : null
}
