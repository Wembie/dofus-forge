import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Clock } from 'lucide-react'
import { eventCountdown, formatTimeLeft, type CosmeticEvent } from './api.ts'
import { useCosmeticsStore } from './store.ts'
import './countdown.css'

const TICK_MS = 30_000

// Server time now: the server's clock when the events were fetched, moved on
// by the time elapsed since, so a wrong device clock doesn't skew the count.
function serverNow(event: Pick<CosmeticEvent, 'serverNow'>, loadedAt: number) {
  const at = Date.parse(event.serverNow)
  return loadedAt && Number.isFinite(at) ? at + Math.max(0, performance.now() - loadedAt) : Date.now()
}

/** "Closes in 5 hours" / "Opens in 3 days" for an event, refreshed every 30 s. */
export function EventCountdown({ event, className }: { event: Pick<CosmeticEvent, 'state' | 'startsAt' | 'endsAt' | 'serverNow'>; className?: string }) {
  const { t, i18n } = useTranslation()
  const loadedAt = useCosmeticsStore(s => s.loadedAt)
  const [now, setNow] = useState(() => serverNow(event, loadedAt))
  useEffect(() => {
    setNow(serverNow(event, loadedAt))
    const timer = window.setInterval(() => setNow(serverNow(event, loadedAt)), TICK_MS)
    return () => clearInterval(timer)
  }, [event, loadedAt])
  const countdown = eventCountdown(event, now)
  if (!countdown) return null
  return (
    <p className={`cosmetic-countdown${countdown.urgent ? ' is-urgent' : ''}${className ? ` ${className}` : ''}`}>
      <Clock size={14} aria-hidden="true" />
      {t(countdown.key, { time: formatTimeLeft(countdown.ms, i18n.language) })}
    </p>
  )
}
