import { useTranslation } from 'react-i18next'
import { Clock } from 'lucide-react'
import { itemImageUrl } from '@/data/loaders.ts'
import { nextParisMidnight } from './almanax.ts'
import { countdownParts } from './useAlmanax.ts'

/** The offered item's game icon in an inventory-style well. */
export function OfferingIcon({ icon, size }: { icon: string | null; size: number }) {
  const src = itemImageUrl(icon)
  return (
    <span className="alx-icon" style={{ width: size, height: size }}>
      {src && <img src={src} alt="" width={size - 8} height={size - 8} loading="lazy" decoding="async" />}
    </span>
  )
}

/** "Changes in 5 h 12 min", with the change time in the visitor's own clock as a hint. */
export function Countdown({ now, showLocal = false }: { now: number; showLocal?: boolean }) {
  const { t, i18n } = useTranslation()
  const next = nextParisMidnight(now)
  const parts = countdownParts(next - now)
  const at = new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit' }).format(next)
  return (
    <div className="alx-countdown">
      <p title={showLocal ? undefined : t('almanax_changes_at', { time: at })}>
        <Clock size={14} aria-hidden="true" />
        <span>{t('almanax_next_in', { time: t(parts.key, { h: parts.h, m: parts.m }) })}</span>
      </p>
      <p className={showLocal ? 'alx-countdown-local' : 'sr-only'}>{t('almanax_changes_at', { time: at })}</p>
    </div>
  )
}
