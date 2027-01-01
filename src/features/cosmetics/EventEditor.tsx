import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Eye, Plus, Trash2 } from 'lucide-react'
import type { CosmeticAsset, LocalizedText } from './assets.ts'
import { localizedText } from './assets.ts'
import type { EventDraft } from './adminApi.ts'
import { DropModal } from './DropModal.tsx'
import type { CosmeticEvent } from './api.ts'
import { CosmeticUserSearch } from './UserSearch.tsx'

export function EventEditor({ initial, locked, items, busy, onSave, onClose }: {
  initial: EventDraft; locked: boolean; items: CosmeticAsset[]; busy: boolean; onSave: (draft: EventDraft) => Promise<EventDraft | undefined>; onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const [draft, setDraft] = useState(initial), [language, setLanguage] = useState<keyof LocalizedText>('es')
  const [preview, setPreview] = useState(false), [query, setQuery] = useState('')
  const update = <K extends keyof EventDraft>(key: K, value: EventDraft[K]) => setDraft(d => ({ ...d, [key]: value }))
  const used = new Set(draft.groups.flatMap(g => g.items))
  const mutateGroup = (index: number, mutation: Partial<EventDraft['groups'][number]>) => update('groups', draft.groups.map((g, i) => i === index ? { ...g, ...mutation } : g))
  const localized = (key: 'title' | 'description', value: string) => update(key, { ...draft[key], [language]: value })
  const filteredItems = items.filter(item => (localizedText(item.name, i18n.language) + ' ' + item.id).toLocaleLowerCase(i18n.language).includes(query.toLocaleLowerCase(i18n.language)))
  const previewEvent: CosmeticEvent = { slug: draft.slug, title: draft.title, description: draft.description,
    startsAt: draft.starts_at, endsAt: draft.ends_at, hideAfterClaim: draft.hide_after_claim, serverNow: new Date().toISOString(), state: 'active', claimedAt: null, choices: {},
    groups: draft.groups.map(g => ({ slug: g.slug, title: g.title, mode: g.mode, bundles: g.bundles })),
    items: draft.groups.flatMap(g => g.items.flatMap(id => { const item = items.find(i => i.id === id); return item ? [{ ...item, groupSlug: g.slug, selectionMode: g.mode === 'all' ? 'included' as const : 'choice' as const, owned: false }] : [] })) }
  async function submit(e: FormEvent) { e.preventDefault(); const rebased = await onSave(draft); if (rebased) setDraft(rebased) }
  function addGroup() {
    let number = draft.groups.length + 1
    while (draft.groups.some(g => g.slug === `group_${number}`)) number++
    update('groups', [...draft.groups, { slug: `group_${number}`, title: { es: t('cosmetic_admin_new_group', { count: number }) }, mode: 'one', items: [] }])
  }
  function addBundle(index: number) {
    const group = draft.groups[index], bundles = group.bundles ?? []
    let number = bundles.length + 1
    while (bundles.some(bundle => bundle.slug === `bundle_${number}`)) number++
    mutateGroup(index, { bundles: [...bundles, { slug: `bundle_${number}`, title: { es: t('cosmetic_admin_bundle_default', { count: number }) }, items: [] }] })
  }
  return <section className="cosmetic-admin-editor">
    <div className="cosmetic-admin-section-heading"><h2>{t(initial.revision ? 'cosmetic_admin_edit_event' : 'cosmetic_admin_new_event')}</h2><button type="button" onClick={onClose} disabled={busy}>{t('report_cancel')}</button></div>
    <form onSubmit={submit} className="cosmetic-admin-form">
      <div className="cosmetic-admin-fields">
        <label>{t('cosmetic_admin_slug')}<input required pattern="[a-z][a-z0-9_]{0,59}" maxLength={60} value={draft.slug} disabled={busy || initial.revision > 0} onChange={e => update('slug', e.target.value)} /></label>
        <label>{t('cosmetic_admin_language')}<select value={language} onChange={e => setLanguage(e.target.value as keyof LocalizedText)}>{(['es', 'en', 'fr', 'pt'] as const).map(lang => <option key={lang} value={lang}>{t(`cosmetic_admin_language_${lang}`)}</option>)}</select></label>
        <label className="is-wide">{t('cosmetic_admin_title_field')}<input required={language === 'es'} maxLength={120} value={draft.title[language] ?? ''} disabled={busy} onChange={e => localized('title', e.target.value)} /></label>
        <label className="is-wide">{t('cosmetic_admin_description')}<textarea maxLength={2000} rows={3} value={draft.description[language] ?? ''} disabled={busy} onChange={e => localized('description', e.target.value)} /></label>
        <p className="cosmetic-admin-hint is-wide">{t('cosmetic_admin_translation_hint')}</p>
        <label>{t('cosmetic_admin_starts')}<input required type="datetime-local" value={draft.starts_at.slice(0, 16)} disabled={busy} onChange={e => update('starts_at', e.target.value ? e.target.value + ':00Z' : '')} /></label>
        <label>{t('cosmetic_admin_permanent')}<input type="checkbox" checked={draft.ends_at === null} disabled={busy} onChange={e => update('ends_at', e.target.checked ? null : new Date(Date.parse(draft.starts_at) + 86400000).toISOString())} /></label>
        {draft.ends_at !== null && <label>{t('cosmetic_admin_ends')}<input required type="datetime-local" value={draft.ends_at.slice(0, 16)} disabled={busy} onChange={e => update('ends_at', e.target.value ? e.target.value + ':00Z' : '')} /></label>}
        <label>{t('cosmetic_admin_hide_claimed')}<input type="checkbox" checked={draft.hide_after_claim ?? false} disabled={busy} onChange={e => update('hide_after_claim', e.target.checked)} /></label>
        <label>{t('cosmetic_admin_status')}<select value={draft.status} disabled={busy} onChange={e => update('status', e.target.value as EventDraft['status'])}>{(['draft', 'published', 'paused', 'archived'] as const).map(status => <option key={status} value={status}>{t(`cosmetic_admin_status_${status}`)}</option>)}</select></label>
        <label>{t('cosmetic_admin_popup')}<select value={draft.popup_mode} disabled={busy} onChange={e => update('popup_mode', e.target.value as EventDraft['popup_mode'])}>{(['auto', 'manual', 'none'] as const).map(mode => <option key={mode} value={mode}>{t(`cosmetic_admin_popup_${mode}`)}</option>)}</select></label>
      </div>
      <div className="cosmetic-admin-section-heading"><div><h3>{t('cosmetic_admin_reward_groups')}</h3><p className="cosmetic-admin-hint">{t(locked ? 'cosmetic_admin_rules_locked' : 'cosmetic_admin_groups_hint')}</p></div><button type="button" onClick={addGroup} disabled={busy || locked || draft.groups.length >= 12}><Plus size={15} aria-hidden="true" />{t('cosmetic_admin_add_group')}</button></div>
      <label className="cosmetic-admin-search">{t('cosmetic_admin_search_items')}<input type="search" value={query} onChange={e => setQuery(e.target.value)} /></label>
      {draft.groups.map((group, index) => <fieldset key={group.slug} className="cosmetic-admin-group" disabled={busy}>
        <legend>{localizedText(group.title, i18n.language) || group.slug}</legend>
        <div className="cosmetic-admin-fields">
          <label>{t('cosmetic_admin_group_title')}<input maxLength={120} value={group.title[language] ?? ''} onChange={e => mutateGroup(index, { title: { ...group.title, [language]: e.target.value } })} /></label>
          <label>{t('cosmetic_admin_group_mode')}<select value={group.mode} disabled={locked} onChange={e => mutateGroup(index, { mode: e.target.value as 'one' | 'all' | 'bundle', bundles: [] })}><option value="one">{t('cosmetic_admin_group_one')}</option><option value="all">{t('cosmetic_admin_group_all')}</option><option value="bundle">{t('cosmetic_admin_group_bundle')}</option></select></label>
        </div>
        <div className="cosmetic-admin-item-grid" tabIndex={0} aria-label={t('cosmetic_admin_search_items')}>{filteredItems.filter(item => !locked || group.items.includes(item.id)).map(item => {
          const selected = group.items.includes(item.id)
          return <label key={item.id} className={'cosmetic-admin-item' + (selected ? ' is-selected' : '')}>
            <img src={item.assetPath} alt="" loading="lazy" width={item.kind === 'banner' ? 192 : 64} height={64} />
            <span><input type="checkbox" checked={selected} disabled={locked || used.has(item.id) && !selected} onChange={() => mutateGroup(index, { items: selected ? group.items.filter(id => id !== item.id) : [...group.items, item.id], bundles: group.bundles?.map(bundle => ({ ...bundle, items: selected ? bundle.items.filter(id => id !== item.id) : bundle.items })) })} />{localizedText(item.name, i18n.language) || item.id}<small>{t(`cosmetic_kind_${item.kind}`)}</small></span>
          </label>
        })}</div>
        {group.mode === 'bundle' && <div className="cosmetic-admin-bundles"><p className="cosmetic-admin-hint">{t('cosmetic_admin_bundles_hint')}</p>{(group.bundles ?? []).map((bundle, bundleIndex) => <fieldset className="cosmetic-admin-group" key={bundle.slug}>
          <legend>{localizedText(bundle.title, i18n.language) || bundle.slug}</legend>
          <label>{t('cosmetic_admin_bundle_title')}<input maxLength={120} required={language === 'es'} value={bundle.title[language] ?? ''} onChange={e => mutateGroup(index, { bundles: group.bundles?.map((b, i) => i === bundleIndex ? { ...b, title: { ...b.title, [language]: e.target.value } } : b) })} /></label>
          <label>{t('cosmetic_admin_bundle_description')}<textarea maxLength={500} rows={2} value={bundle.description?.[language] ?? ''} onChange={e => mutateGroup(index, { bundles: group.bundles?.map((b, i) => i === bundleIndex ? { ...b, description: { ...b.description, [language]: e.target.value } } : b) })} /></label>
          <label>{t('cosmetic_admin_bundle_standby')}<input type="checkbox" checked={bundle.available === false} disabled={locked} onChange={e => mutateGroup(index, { bundles: group.bundles?.map((b, i) => i === bundleIndex ? { ...b, available: !e.target.checked, items: [] } : b) })} /></label>
          {bundle.available !== false && <div className="cosmetic-admin-item-grid">{items.filter(item => group.items.includes(item.id)).map(item => <label className="cosmetic-admin-item" key={item.id}><img src={item.assetPath} alt="" width={64} height={64} loading="lazy" /><span><input type="checkbox" checked={bundle.items.includes(item.id)} disabled={locked} onChange={() => mutateGroup(index, { bundles: group.bundles?.map((b, i) => i === bundleIndex ? { ...b, items: b.items.includes(item.id) ? b.items.filter(id => id !== item.id) : [...b.items, item.id] } : b) })} />{localizedText(item.name, i18n.language)}<small>{t(`cosmetic_kind_${item.kind}`)}</small></span></label>)}</div>}
          <button type="button" disabled={locked} onClick={() => mutateGroup(index, { bundles: group.bundles?.filter((_, i) => i !== bundleIndex) })}>{t('cosmetic_admin_remove_bundle')}</button>
        </fieldset>)}<button type="button" disabled={locked || (group.bundles?.length ?? 0) >= 100} onClick={() => addBundle(index)}><Plus size={15} aria-hidden="true" />{t('cosmetic_admin_add_bundle')}</button></div>}
        <div className="cosmetic-admin-group-footer"><span>{t('cosmetic_admin_selected_count', { count: group.items.length })}</span><button type="button" disabled={locked} onClick={() => update('groups', draft.groups.filter((_, i) => i !== index))}><Trash2 size={14} aria-hidden="true" />{t('cosmetic_admin_remove_group')}</button></div>
      </fieldset>)}
      <div className="cosmetic-admin-section-heading"><div><h3>{t('cosmetic_admin_audience')}</h3><p className="cosmetic-admin-hint">{t('cosmetic_admin_audience_hint')}</p></div></div>
      <label>{t('cosmetic_admin_audience')}<select value={draft.audience} disabled={busy} onChange={e => update('audience', e.target.value as EventDraft['audience'])}><option value="everyone">{t('cosmetic_admin_audience_everyone')}</option><option value="selected">{t('cosmetic_admin_audience_selected')}</option></select></label>
      {draft.audience === 'selected' && <CosmeticRecipients ids={draft.recipients} initialNames={draft.recipientNames ?? {}} disabled={busy} onChange={ids => update('recipients', ids)} />}
      <footer className="cosmetic-admin-actions"><button type="button" disabled={!draft.groups.length || !draft.starts_at || draft.ends_at === ''} onClick={() => setPreview(true)}><Eye size={15} aria-hidden="true" />{t('cosmetic_admin_preview')}</button><button className="site-primary" type="submit" disabled={busy}>{t(busy ? 'cosmetic_admin_saving' : draft.status === 'published' ? 'cosmetic_admin_save_publish' : 'cosmetic_admin_save')}</button></footer>
    </form>
    {preview && <DropModal event={previewEvent} preview onClose={() => setPreview(false)} />}
  </section>
}

function CosmeticRecipients({ ids, onChange, disabled, initialNames }: { ids: string[]; onChange: (ids: string[]) => void; disabled: boolean; initialNames: Record<string, string> }) {
  const { t } = useTranslation()
  const [names, setNames] = useState<Record<string, string>>(initialNames)
  return <div className="cosmetic-admin-recipients"><CosmeticUserSearch disabled={disabled} onChoose={user => { setNames(n => ({ ...n, [user.id]: user.username })); if (!ids.includes(user.id)) onChange([...ids, user.id]) }} />
    <ul>{ids.map(id => <li key={id}><span>{names[id] ?? initialNames[id] ?? id}</span><button type="button" disabled={disabled} aria-label={t('cosmetic_admin_remove_recipient', { user: names[id] ?? initialNames[id] ?? id })} onClick={() => onChange(ids.filter(value => value !== id))}>×</button></li>)}</ul>
  </div>
}
