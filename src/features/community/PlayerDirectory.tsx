import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Flame, Heart, Layers, Loader2, WifiOff } from 'lucide-react'
import { DIRECTORY_PAGE_SIZE, PLAYER_SORTS, listCommunityProfiles, type DirectoryPlayer, type PlayerSort } from './api.ts'
import { MemberAvatar } from './MemberAvatar.tsx'
import { CustomRankBadge } from '@/features/ranks/CustomRankBadge.tsx'

type State = { players: DirectoryPlayer[]; total: number; page: number; status: 'loading' | 'done' | 'failed' }

/** Every player as a card, 24 at a time; the order is the visitor's choice. */
export function PlayerDirectory({ prefix }: { prefix: string }) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const [sort, setSort] = useState<PlayerSort>('builds')
  const [page, setPage] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<State>({ players: [], total: 0, page: -1, status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    setState(prev => ({ ...prev, status: 'loading' }))
    listCommunityProfiles(sort, page, fetch, controller.signal)
      .then(result => setState(prev => ({
        players: page === 0 ? result.players : [...prev.players, ...result.players.filter(p => !prev.players.some(shown => shown.username === p.username))],
        total: result.total, page, status: 'done',
      })))
      .catch(() => { if (!controller.signal.aborted) setState(prev => ({ ...prev, status: 'failed' })) })
    return () => controller.abort()
  }, [sort, page, attempt])

  const changeSort = (next: PlayerSort) => { setSort(next); setPage(0); setState({ players: [], total: 0, page: -1, status: 'loading' }) }
  const month = new Intl.DateTimeFormat(i18n.language, { month: 'short', year: 'numeric' })
  const nf = new Intl.NumberFormat(i18n.language)
  const hasMore = state.status === 'done' && (state.page + 1) * DIRECTORY_PAGE_SIZE < state.total

  return (
    <section className="community-directory" aria-labelledby={`${id}-title`}>
      <div className="community-directory-head">
        <h2 id={`${id}-title`}>{t('community_players_total', { count: state.total })}</h2>
        <div className="community-sort">
          <label htmlFor={`${id}-sort`}>{t('lib_sort')}</label>
          <select id={`${id}-sort`} value={sort} onChange={e => changeSort(e.target.value as PlayerSort)}>
            {PLAYER_SORTS.map(value => <option key={value} value={value}>{t(`community_sort_${value}`)}</option>)}
          </select>
        </div>
      </div>

      {state.players.length > 0 && (
        <ul className="community-cards">
          {state.players.map(player => (
            <li key={player.username}>
              <Link to={`/${prefix}u/${player.username}`} className="community-card">
                <MemberAvatar member={player} />
                <strong>{player.username}</strong>
                {player.ranks.length > 0 && (
                  <span className="community-card-ranks">
                    <CustomRankBadge rank={player.ranks[0]} />
                    {player.ranks.length > 1 && <small title={player.ranks.slice(1).map(r => r.name).join(', ')}>+{player.ranks.length - 1}</small>}
                  </span>
                )}
                {player.joined && <small>{t('community_member_since', { date: month.format(new Date(player.joined)) })}</small>}
                <dl>
                  <div><dt><Layers size={13} aria-hidden="true" />{t('community_stat_builds')}</dt><dd>{nf.format(player.publicBuilds)}</dd></div>
                  <div><dt><Heart size={13} aria-hidden="true" />{t('community_stat_likes')}</dt><dd>{nf.format(player.likes)}</dd></div>
                  <div><dt><Flame size={13} aria-hidden="true" />{t('community_stat_streak')}</dt><dd>{nf.format(player.streak)}</dd></div>
                </dl>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {state.status === 'loading' && (
        <p className="community-loading" role="status"><Loader2 size={18} className="animate-spin" aria-hidden="true" />{t('community_players_loading')}</p>
      )}
      {state.status === 'failed' && (
        <div className="account-empty community-empty" role="alert">
          <WifiOff size={30} aria-hidden="true" />
          <h2>{t('load_failed_title')}</h2>
          <p>{t('load_failed_hint')}</p>
          <button type="button" className="site-primary" onClick={() => setAttempt(n => n + 1)}>{t('explore_retry')}</button>
        </div>
      )}
      {state.status === 'done' && !state.players.length && <p className="community-empty-line">{t('community_players_empty')}</p>}
      {hasMore && (
        <button type="button" className="community-more" onClick={() => setPage(state.page + 1)}>{t('explore_load_more')}</button>
      )}
    </section>
  )
}
