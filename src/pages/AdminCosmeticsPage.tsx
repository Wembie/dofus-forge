import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { BarChart3, Copy, Gift, Plus, RefreshCw } from 'lucide-react'
import { SiteHeader } from '@/components/SiteHeader.tsx'
import { SiteFooter } from '@/components/SiteFooter.tsx'
import { useAuthStore } from '@/store/authStore.ts'
import { langPathPrefix } from '@/i18n/langPath.ts'
import { usePageSeo, type SeoLang } from '@/seo/useSeoMeta.ts'
import { emptyEvent, fetchCosmeticWorkspace, grantCosmetic, rebaseEventDraft, registerCosmetic, saveCosmeticEvent, type AdminEvent, type CosmeticUserOption, type CosmeticWorkspace, type EventDraft } from '@/features/cosmetics/adminApi.ts'
import { isLocalCosmeticPath, localizedText, useCosmeticAssets, type CosmeticAsset } from '@/features/cosmetics/assets.ts'
import { EventEditor } from '@/features/cosmetics/EventEditor.tsx'
import { EventReport } from '@/features/cosmetics/EventReport.tsx'
import { CosmeticUserSearch } from '@/features/cosmetics/UserSearch.tsx'
import { useCosmeticsStore, COSMETICS_CHANGED } from '@/features/cosmetics/store.ts'
import '@/features/admin/admin.css'
import '@/features/cosmetics/adminCosmetics.css'

const EMPTY: CosmeticWorkspace = { events: [], items: [], history: [] }
export function AdminCosmeticsPage() {
  const { t, i18n } = useTranslation(), prefix = langPathPrefix(i18n.language)
  const role = useAuthStore(s => s.profile?.role), userId = useAuthStore(s => s.session?.user.id), authLoading = useAuthStore(s => s.loading)
  const [workspace, setWorkspace] = useState(EMPTY), [loading, setLoading] = useState(true), [error, setError] = useState(false)
  const [tab, setTab] = useState<'events' | 'items' | 'grants' | 'history'>('events'), [query, setQuery] = useState(''), [status, setStatus] = useState('all')
  const [editor, setEditor] = useState<{ key: string; draft: EventDraft; locked: boolean } | null>(null)
  const [report, setReport] = useState<AdminEvent | null>(null)
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState<string | null>(null)
  const [selectedUser, setSelectedUser] = useState<CosmeticUserOption | null>(null), [grantItem, setGrantItem] = useState(''), [note, setNote] = useState('')
  usePageSeo(i18n.language.slice(0, 2) as SeoLang, 'admin/cosmetics', { title: `${t('cosmetic_admin_heading')} · Dofus Forge`, noindex: true })
  const load = useCallback(async () => {
    setLoading(true); setError(false)
    try { const data = await fetchCosmeticWorkspace(); setWorkspace(data); useCosmeticAssets.setState({ items: data.items }) }
    catch { setError(true) } finally { setLoading(false) }
  }, [])
  useEffect(() => { if (role === 'admin' && userId) void load() }, [role, userId, load])
  async function act(action: () => Promise<string>, after?: () => void, onConflict?: () => Promise<string>) {
    if (busy) return
    setBusy(true); setNotice(null)
    try { const message = await action(); setNotice(message); after?.(); await load(); await useCosmeticsStore.getState().refresh(userId ?? null, true); window.dispatchEvent(new Event(COSMETICS_CHANGED)) }
    catch (error) { const message = error instanceof Error ? error.message : ''; setNotice(message.includes('COSMETIC_EVENT_CONFLICT') ? await onConflict?.() ?? 'cosmetic_admin_conflict' : message.includes('COSMETIC_EVENT_RULES_LOCKED') ? 'cosmetic_admin_rules_locked' : message.includes('INVALID') ? 'cosmetic_admin_invalid' : 'cosmetic_admin_save_error') }
    finally { setBusy(false) }
  }
  async function saveEvent(draft: EventDraft) {
    let rebased: EventDraft | undefined
    await act(async () => { await saveCosmeticEvent(draft); return 'cosmetic_admin_event_saved' }, () => setEditor(null), async () => {
      if (!draft.revision) return 'admin_ranks_slug_taken'
      const data = await fetchCosmeticWorkspace().catch(() => null), live = data?.events.find(e => e.slug === draft.slug)
      if (!editor || !data || !live) return 'cosmetic_admin_conflict'
      const result = rebaseEventDraft(editor.draft, draft, live)
      rebased = result.draft
      setWorkspace(data); setEditor({ ...editor, draft: live, locked: live.claimCount > 0 })
      return result.rewardsReverted ? 'cosmetic_admin_conflict_claims' : 'cosmetic_admin_conflict_merged'
    })
    return rebased
  }
  function edit(event?: AdminEvent, duplicate = false) {
    const draft = event ? structuredClone(event) : emptyEvent()
    if (duplicate) Object.assign(draft, { ...emptyEvent(), title: draft.title, description: draft.description, groups: draft.groups, slug: `${draft.slug.slice(0, 54)}_copy` })
    setEditor({ key: `${draft.slug || 'new'}-${Date.now()}`, draft, locked: !duplicate && !!event?.claimCount })
  }
  const events = workspace.events.filter(e => (status === 'all' || e.status === status) && (localizedText(e.title, i18n.language) + ' ' + e.slug).toLowerCase().includes(query.toLowerCase()))
  if (!authLoading && (!userId || role !== 'admin')) return <Navigate to={`/${prefix}`} replace />
  return <div className="min-h-screen bg-forge-bg text-forge-text flex flex-col"><SiteHeader /><main id="main-content" className="admin-page flex-1"><div className="admin-study">
    <nav className="admin-crumbs" aria-label={t('admin_hub_breadcrumb')}><Link to={`/${prefix}admin`}>{t('admin_nav')}</Link><span aria-hidden="true">/</span><span aria-current="page">{t('cosmetic_admin_heading')}</span></nav>
    <header className="admin-heading"><div><p className="admin-eyebrow"><Gift size={14} aria-hidden="true" />{t('admin_hub_private')}</p><h1>{t('cosmetic_admin_heading')}</h1><p>{t('cosmetic_admin_intro')}</p></div><button type="button" onClick={() => void load()} disabled={loading || busy || !!editor}><RefreshCw size={15} aria-hidden="true" />{t('cosmetic_admin_refresh')}</button></header>
    <nav className="admin-tabs" aria-label={t('cosmetic_admin_sections')}>{(['events', 'items', 'grants', 'history'] as const).map(value => <button type="button" key={value} disabled={busy && !!editor} aria-current={tab === value ? 'page' : undefined} onClick={() => { setTab(value); setEditor(null) }}>{t(`cosmetic_admin_tab_${value}`)}<span>{value === 'events' ? workspace.events.length : value === 'items' ? workspace.items.length : ''}</span></button>)}</nav>
    {notice && <p role="status" className="cosmetic-admin-notice">{t(notice)}</p>}
    {authLoading || loading ? <p role="status">{t('cosmetic_admin_loading')}</p> : error ? <div role="alert"><p>{t('cosmetic_admin_load_error')}</p><button type="button" onClick={() => void load()}>{t('cosmetic_admin_refresh')}</button></div> : <>
      {tab === 'events' && (report ? <EventReport key={report.slug} event={report} items={workspace.items} onClose={() => setReport(null)} /> : editor ? <EventEditor key={editor.key} initial={editor.draft} locked={editor.locked} items={workspace.items} busy={busy} onClose={() => setEditor(null)} onSave={saveEvent} /> : <section>
        <div className="cosmetic-admin-section-heading"><h2>{t('cosmetic_admin_tab_events')}</h2><button className="site-primary" type="button" onClick={() => edit()}><Plus size={16} aria-hidden="true" />{t('cosmetic_admin_new_event')}</button></div>
        <div className="cosmetic-admin-fields"><label>{t('cosmetic_admin_search_events')}<input type="search" value={query} onChange={e => setQuery(e.target.value)} /></label><label>{t('cosmetic_admin_status')}<select value={status} onChange={e => setStatus(e.target.value)}><option value="all">{t('cosmetic_source_all')}</option>{(['draft', 'published', 'paused', 'archived'] as const).map(value => <option key={value} value={value}>{t(`cosmetic_admin_status_${value}`)}</option>)}</select></label></div>
        <div className="cosmetic-admin-events">{events.map(event => <article key={event.slug} className="cosmetic-admin-event"><div><span className="cosmetic-admin-state">{t(`cosmetic_admin_status_${event.status}`)}</span><h3>{localizedText(event.title, i18n.language) || event.slug}</h3><p>{localizedText(event.description, i18n.language)}</p><small>{new Date(event.starts_at).toLocaleString(i18n.language, { timeZone: 'UTC' })} — {event.ends_at ? new Date(event.ends_at).toLocaleString(i18n.language, { timeZone: 'UTC' }) + ' UTC' : t('cosmetic_drop_permanent')}</small><p>{t('cosmetic_admin_claim_count', { count: event.claimCount })} · {t('cosmetic_admin_group_count', { count: event.groups.length })}</p></div><div className="cosmetic-admin-actions"><button type="button" onClick={() => setReport(event)}><BarChart3 size={14} aria-hidden="true" />{t('cosmetic_report_open')}</button><button type="button" onClick={() => edit(event)}>{t('cosmetic_admin_edit')}</button><button type="button" onClick={() => edit(event, true)}><Copy size={14} aria-hidden="true" />{t('cosmetic_admin_duplicate')}</button></div></article>)}</div>
        {!events.length && <p className="admin-state">{t('cosmetic_admin_empty_events')}</p>}
      </section>)}
      {tab === 'items' && <CosmeticLibrary items={workspace.items} busy={busy} onRegister={item => void act(async () => { await registerCosmetic(item); return 'cosmetic_admin_item_saved' })} />}
      {tab === 'grants' && <section><h2>{t('cosmetic_admin_tab_grants')}</h2><p className="cosmetic-admin-hint">{t('cosmetic_admin_grant_hint')}</p><form className="cosmetic-admin-form" onSubmit={e => { e.preventDefault(); if (selectedUser) void act(async () => await grantCosmetic(selectedUser.id, grantItem, note) ? 'cosmetic_admin_already_owned' : 'cosmetic_admin_granted', () => setNote('')) }}>
        <CosmeticUserSearch disabled={busy} onChoose={setSelectedUser} />{selectedUser && <p className="cosmetic-admin-recipient">@{selectedUser.username}</p>}
        <label>{t('cosmetic_admin_item')}<select value={grantItem} onChange={e => setGrantItem(e.target.value)} required disabled={busy}><option value="">{t('cosmetic_admin_select_item')}</option>{workspace.items.map(item => <option key={item.id} value={item.id}>{localizedText(item.name, i18n.language) || item.id} · {t(`cosmetic_kind_${item.kind}`)}</option>)}</select></label>
        {workspace.items.find(i => i.id === grantItem) && <img className="cosmetic-admin-grant-preview" src={workspace.items.find(i => i.id === grantItem)!.assetPath} alt="" width={160} height={160} />}
        <label>{t('cosmetic_admin_note')}<textarea required minLength={3} maxLength={500} value={note} onChange={e => setNote(e.target.value)} disabled={busy} /></label><div className="cosmetic-admin-actions"><button className="site-primary" type="submit" disabled={busy || !selectedUser}>{t('cosmetic_admin_grant')}</button></div>
      </form></section>}
      {tab === 'history' && <section><h2>{t('cosmetic_admin_tab_history')}</h2><p className="cosmetic-admin-hint">{t('cosmetic_admin_history_hint')}</p><div className="cosmetic-admin-events">{workspace.history.map(row => <article key={row.id} className="cosmetic-admin-event"><div><strong>{t(`cosmetic_admin_action_${row.action}`)}</strong><p>{row.event_slug ?? row.target_username ?? row.cosmetic_id}</p>{row.note && <p>{row.note}</p>}<small>{row.actor_username ?? '—'} · {new Date(row.created_at).toLocaleString(i18n.language, { timeZone: 'UTC' })} UTC</small></div></article>)}</div>{!workspace.history.length && <p>{t('cosmetic_admin_empty_history')}</p>}</section>}
    </>}
  </div></main><SiteFooter /></div>
}

export default AdminCosmeticsPage

type NewCosmetic = Parameters<typeof registerCosmetic>[0]
function CosmeticLibrary({ items, busy, onRegister }: { items: CosmeticAsset[]; busy: boolean; onRegister: (item: NewCosmetic) => void }) {
  const { t, i18n } = useTranslation()
  const [show, setShow] = useState(false), [language, setLanguage] = useState<'es' | 'en' | 'fr' | 'pt'>('es'), [query, setQuery] = useState('')
  const [draft, setDraft] = useState<NewCosmetic>({ id: '', kind: 'avatar', appearance_slug: '', asset_path: '', name: { es: '' }, frame_outset: 10 })
  const path = draft.kind === 'frame' ? draft.asset_path : `/${draft.kind}s/exclusive/v1/${(draft.appearance_slug ?? '').replace(/_/g, '-')}.webp`
  const safe = isLocalCosmeticPath(draft.kind, draft.appearance_slug, path)
  function submit(e: FormEvent) { e.preventDefault(); onRegister({ ...draft, appearance_slug: draft.kind === 'frame' ? null : draft.appearance_slug, asset_path: path }) }
  return <section><div className="cosmetic-admin-section-heading"><h2>{t('cosmetic_admin_tab_items')}</h2><button type="button" onClick={() => setShow(value => !value)}><Plus size={15} aria-hidden="true" />{t('cosmetic_admin_register_item')}</button></div>
    {show && <form onSubmit={submit} className="cosmetic-admin-form cosmetic-admin-group"><p className="cosmetic-admin-hint">{t('cosmetic_admin_asset_hint')}</p><div className="cosmetic-admin-fields">
      <label>{t('cosmetic_admin_item_id')}<input required pattern="[a-z][a-z0-9_]{0,79}" value={draft.id} disabled={busy} onChange={e => setDraft(d => ({ ...d, id: e.target.value }))} /></label>
      <label>{t('cosmetic_admin_kind')}<select value={draft.kind} disabled={busy} onChange={e => setDraft(d => ({ ...d, kind: e.target.value as CosmeticAsset['kind'] }))}>{(['avatar', 'banner', 'frame'] as const).map(kind => <option key={kind} value={kind}>{t(`cosmetic_kind_${kind}`)}</option>)}</select></label>
      {draft.kind !== 'frame' ? <label>{t('cosmetic_admin_appearance_slug')}<input required pattern="[a-z][a-z0-9_]{0,59}" value={draft.appearance_slug ?? ''} disabled={busy} onChange={e => setDraft(d => ({ ...d, appearance_slug: e.target.value }))} /></label> : <><label>{t('cosmetic_admin_asset_path')}<input required value={draft.asset_path} disabled={busy} onChange={e => setDraft(d => ({ ...d, asset_path: e.target.value }))} /></label><label>{t('cosmetic_admin_frame_outset')}<input type="number" min={0} max={25} step={0.5} value={draft.frame_outset} disabled={busy} onChange={e => setDraft(d => ({ ...d, frame_outset: Number(e.target.value) }))} /></label></>}
      <label>{t('cosmetic_admin_language')}<select value={language} onChange={e => setLanguage(e.target.value as typeof language)}>{(['es', 'en', 'fr', 'pt'] as const).map(lang => <option key={lang} value={lang}>{t(`cosmetic_admin_language_${lang}`)}</option>)}</select></label>
      <label>{t('cosmetic_admin_item_name')}<input maxLength={120} required={language === 'es'} value={draft.name[language] ?? ''} disabled={busy} onChange={e => setDraft(d => ({ ...d, name: { ...d.name, [language]: e.target.value } }))} /></label>
    </div><p className="cosmetic-admin-hint">{t('cosmetic_admin_translation_hint')}</p>{safe && <img className="cosmetic-admin-grant-preview" src={import.meta.env.BASE_URL + path.slice(1)} alt="" width={160} height={160} />}<div className="cosmetic-admin-actions"><button className="site-primary" type="submit" disabled={busy || !safe}>{t('cosmetic_admin_save_item')}</button></div></form>}
    <label className="cosmetic-admin-search">{t('cosmetic_admin_search_items')}<input type="search" value={query} onChange={e => setQuery(e.target.value)} /></label>
    <div className="cosmetic-admin-item-grid is-library">{items.filter(i => (localizedText(i.name, i18n.language) + ' ' + i.id).toLowerCase().includes(query.toLowerCase())).map(item => <article key={item.id} className="cosmetic-admin-item"><img src={item.assetPath} alt="" width={96} height={96} loading="lazy" /><span><strong>{localizedText(item.name, i18n.language) || item.id}</strong><small>{t(`cosmetic_kind_${item.kind}`)}</small><small>{item.id}</small></span></article>)}</div>
  </section>
}
