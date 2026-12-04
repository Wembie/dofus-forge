import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { searchCosmeticUsers, type CosmeticUserOption } from './adminApi.ts'
export function CosmeticUserSearch({ disabled, onChoose }: { disabled: boolean; onChoose: (user: CosmeticUserOption) => void }) {
  const { t } = useTranslation(), id = useId()
  const [query, setQuery] = useState(''), [matches, setMatches] = useState<CosmeticUserOption[]>([]), [error, setError] = useState(false)
  useEffect(() => {
    let cancelled = false
    setMatches([]); setError(false)
    if (query.trim().length < 2) return
    const timer = setTimeout(() => { void searchCosmeticUsers(query).then(users => { if (!cancelled) setMatches(users) }).catch(() => { if (!cancelled) setError(true) }) }, 250)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [query])
  return <div className="cosmetic-admin-user-search"><label htmlFor={id}>{t('cosmetic_admin_search_users')}</label><input id={id} type="search" value={query} maxLength={30} disabled={disabled} onChange={e => setQuery(e.target.value)} />
    {error && <p role="alert">{t('cosmetic_admin_load_error')}</p>}
    {matches.length > 0 && <ul>{matches.map(user => <li key={user.id}><button type="button" disabled={disabled} onClick={() => { onChoose(user); setQuery('') }}>@{user.username}</button></li>)}</ul>}
  </div>
}
