import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ArrowUpRight, Search } from 'lucide-react'
import { Modal, normalizeSearch } from '@/ui'
import { isSafeImageUrl } from '@/store/authStore.ts'
import { langPathPrefix } from '@/i18n/langPath.ts'
import { fetchFollowers, fetchFollowing, type FollowProfile } from './api.ts'
import '@/features/account/account.css'

type Props = {
  userId:  string
  type:    'followers' | 'following'
  onClose: () => void
}

// Intrinsic size of the largest .account-avatar (70px): reserves the box before the image arrives.
export function AccountAvatar({ username, url }: { username: string; url?: string | null }) {
  return (
    <span className="account-avatar" aria-hidden="true">
      {isSafeImageUrl(url) ? <img src={url} alt="" width={70} height={70} loading="lazy" decoding="async" /> : username.slice(0, 1).toUpperCase()}
    </span>
  )
}

/** The accounts behind a followers/following count, searchable; each opens its
 * profile. Opened from a public profile or the Account page; fetches only while open,
 * one page at a time. */
export function FollowListModal({ userId, type, onClose }: Props) {
  const { t, i18n } = useTranslation()
  const prefix = langPathPrefix(i18n.language)
  const [rows, setRows]       = useState<FollowProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed]   = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [page, setPage]       = useState(0)
  const [reloadKey, setReloadKey] = useState(0)
  const [query, setQuery]     = useState('')
  const deferredQuery = useDeferredValue(query)
  const request = useRef(0)

  useEffect(() => { setRows([]); setPage(0); setHasMore(false) }, [userId, type])

  useEffect(() => {
    const id = ++request.current
    setLoading(true)
    setFailed(false)
    const fetcher = type === 'followers' ? fetchFollowers : fetchFollowing
    fetcher(userId, page).then(({ data, hasMore: more, error }) => {
      if (id !== request.current) return
      setLoading(false)
      if (error) { setFailed(true); return }
      setRows(prev => (page === 0 ? data : [...prev, ...data.filter(p => !prev.some(r => r.id === p.id))]))
      setHasMore(more)
    })
    return () => { request.current++ }
  }, [userId, type, page, reloadKey])

  const searchable = useMemo(() => rows.map(p => ({ p, text: normalizeSearch(`${p.username} ${p.display_name ?? ''}`) })), [rows])
  const matches = useMemo(() => {
    const needle = normalizeSearch(deferredQuery)
    return needle ? searchable.filter(r => r.text.includes(needle)).map(r => r.p) : rows
  }, [searchable, rows, deferredQuery])

  const firstLoad = loading && rows.length === 0

  return (
    <Modal open onClose={onClose} title={t(type === 'followers' ? 'people_followers_title' : 'people_following_title')} size="md">
      <div className="people-dialog">
        {rows.length > 5 && (
          <label className="people-search">
            <Search size={17} aria-hidden="true" />
            <span className="sr-only">{t('account_search_people')}</span>
            <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t('account_search_people')} />
          </label>
        )}
        {firstLoad ? (
          <p role="status" className="account-list-state">{t('auth_loading')}</p>
        ) : failed && rows.length === 0 ? (
          <div className="account-list-state" role="alert">
            <p>{t('people_load_error')}</p>
            <button type="button" className="account-button" onClick={() => setReloadKey(k => k + 1)}>{t('explore_retry')}</button>
          </div>
        ) : !matches.length ? (
          <p className="account-list-state">
            {t(query ? 'lib_no_matches' : type === 'followers' ? 'account_no_followers' : 'account_no_following')}
          </p>
        ) : (
          <ul>
            {matches.map(p => (
              <li key={p.id}>
                <Link className="people-open" to={`/${prefix}u/${p.username}`} onClick={onClose}>
                  <AccountAvatar username={p.username} url={p.avatar_url} />
                  <span>
                    <b>{p.username}</b>
                    {p.display_name && <small>{p.display_name}</small>}
                  </span>
                  <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {rows.length > 0 && failed && (
          <div className="account-list-state" role="alert">
            <p>{t('people_load_error')}</p>
            <button type="button" className="account-button" onClick={() => setReloadKey(k => k + 1)}>{t('explore_retry')}</button>
          </div>
        )}
        {rows.length > 0 && hasMore && !failed && (
          <button type="button" className="account-button" disabled={loading} onClick={() => setPage(p => p + 1)}>
            {t(loading ? 'auth_loading' : 'explore_load_more')}
          </button>
        )}
      </div>
    </Modal>
  )
}
