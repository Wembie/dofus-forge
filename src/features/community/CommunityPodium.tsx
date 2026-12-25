import { CalendarCheck, ChevronDown, Crown, Eye, GitFork, Heart, MessageSquare, Star, UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { CommunityMember, CreatorEntry } from './api.ts'
import { landscapeStyle } from './landscape.ts'
import { MemberAvatar } from './MemberAvatar.tsx'

export type RankedMember = { member: CommunityMember | CreatorEntry; value: number; rank: number }

const activities = [
  ['views', 'community_views', Eye], ['likes', 'community_likes', Heart],
  ['ratings', 'community_ratings', Star], ['remixes', 'community_remixes', GitFork],
  ['comments', 'community_comments', MessageSquare], ['activeDays', 'community_active_days', CalendarCheck],
] as const

export function CommunityPodium({ rows, board, prefix, landscape }: {
  rows: RankedMember[]
  board: 'creators' | 'streaks'
  prefix: string
  landscape?: string
}) {
  const { t, i18n } = useTranslation()
  const full = new Intl.NumberFormat(i18n.language)
  const compact = new Intl.NumberFormat(i18n.language, { notation: 'compact', maximumFractionDigits: 1 })
  const creators = rows.slice(0, 3).map(row => row.member).filter((m): m is CreatorEntry => 'score' in m)

  return (
    <div className="community-stage" style={landscape ? landscapeStyle(landscape) : undefined}>
      <ol className="community-podium" aria-label={t('community_podium_label')} role="list">
        {[1, 2, 3].map(rank => {
          const row = rows[rank - 1]
          const place = (
            <span className="podium-place">
              {rank === 1 && <Crown size={16} aria-hidden="true" />}
              <span aria-hidden="true">#{rank}</span>
              <span className="sr-only">{t('community_podium_place', { rank })}</span>
            </span>
          )
          return (
            <li className={`community-step is-rank-${rank}`} key={rank} value={rank}>
              {row ? (
                <Link to={`/${prefix}u/${row.member.username}`} className="podium-entry">
                  {place}
                  <MemberAvatar member={row.member} />
                  <span className="podium-identity">
                    <strong>{row.member.username}</strong>
                    <small>{t('community_public_builds', { count: row.member.publicBuilds })}</small>
                  </span>
                  <span className="podium-score" title={full.format(row.value)}>
                    <b>{row.value < 10000 ? full.format(row.value) : (
                      <><span aria-hidden="true">{compact.format(row.value)}</span><span className="sr-only">{full.format(row.value)}</span></>
                    )}</b>
                    {' '}{t(board === 'creators' ? 'community_points' : 'community_day_unit', { count: row.value })}
                  </span>
                </Link>
              ) : (
                <div className="podium-entry is-open">
                  {place}
                  <span className="podium-vacancy" aria-hidden="true"><UserRound size={24} /></span>
                  <span className="podium-identity">
                    <strong>{t('community_spot_open')}</strong>
                    <small>{t(board === 'creators' ? 'community_spot_open_creators' : 'community_spot_open_streaks')}</small>
                  </span>
                </div>
              )}
            </li>
          )
        })}
      </ol>
      {creators.length > 0 && (
        <details className="podium-activity">
          <summary>{t('community_podium_activity')}<ChevronDown size={16} aria-hidden="true" /></summary>
          {creators.map(entry => (
            <div className="podium-activity-row" key={entry.username}>
              <strong>{entry.username}</strong>
              <dl>
                {activities.filter(([field]) => entry[field] > 0).map(([field, label, Icon]) => (
                  <div key={field}>
                    <dt><Icon size={14} aria-hidden="true" />{t(label)}</dt>
                    <dd>{full.format(entry[field])}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </details>
      )}
    </div>
  )
}
