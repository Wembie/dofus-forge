import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ArrowRight, Lock, Sparkles } from 'lucide-react'
import { langPathPrefix } from '@/i18n/langPath.ts'
import { fetchMyBuildBreakdown, type BuildBreakdown } from './buildQuota.ts'

/** The owner's own builds by visibility and their quota, on their own public
 * profile only. Visitors never get these counts from the server. */
export function OwnerBuildBreakdown({ userId, fetcher = fetchMyBuildBreakdown }: {
  userId: string
  fetcher?: () => Promise<BuildBreakdown | null>
}) {
  const { t, i18n } = useTranslation()
  const [breakdown, setBreakdown] = useState<BuildBreakdown | null>(null)

  useEffect(() => {
    let cancelled = false
    setBreakdown(null)
    fetcher().then(data => { if (!cancelled) setBreakdown(data) })
    return () => { cancelled = true }
  }, [userId, fetcher])

  if (!breakdown) return null
  const total = breakdown.public + breakdown.unlisted + breakdown.private
  const quota = breakdown.quota
  const fill = quota?.limit ? Math.min(100, Math.round(quota.used / quota.limit * 100)) : 0
  const rows = [
    [total, 'profile_owner_total'],
    [breakdown.public, 'profile_owner_public'],
    [breakdown.unlisted, 'profile_owner_unlisted'],
    [breakdown.private, 'profile_owner_private'],
  ] as const

  return (
    <section className="profile-owner-builds" aria-labelledby="profile-owner-builds-title">
      <header>
        <h2 id="profile-owner-builds-title">{t('profile_owner_title')}</h2>
        <p><Lock size={13} aria-hidden="true" />{t('profile_owner_note')}</p>
      </header>
      <dl>
        {rows.map(([value, key]) => (
          <div key={key} data-kind={key === 'profile_owner_total' ? 'total' : undefined}>
            <dt>{t(key)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {breakdown.unlisted + breakdown.private > 0 && (
        <p className="profile-owner-points">
          <Sparkles size={13} aria-hidden="true" />
          {t('profile_owner_points_hint', { count: breakdown.unlisted + breakdown.private })}
        </p>
      )}
      <footer>
        {quota && (
          <div className="profile-owner-quota">
            <span>{t('streak_build_capacity_label')}</span>
            <strong>{t(quota.limit === null ? 'streak_build_capacity_unlimited' : 'streak_build_capacity', { used: quota.used, limit: quota.limit })}</strong>
            <Link to={`/${langPathPrefix(i18n.language)}streaks#slots`} className="profile-owner-guide">{t('streaks_guide_slots_link')}</Link>
            {quota.limit !== null && (
              <div className="profile-owner-bar" data-full={quota.used >= quota.limit || undefined} aria-hidden="true">
                <i style={{ width: `${fill}%` }} />
              </div>
            )}
          </div>
        )}
        <Link to={`/${langPathPrefix(i18n.language)}my-builds`}>{t('profile_owner_manage')}<ArrowRight size={14} aria-hidden="true" /></Link>
      </footer>
    </section>
  )
}
