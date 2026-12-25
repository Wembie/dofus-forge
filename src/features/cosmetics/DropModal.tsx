import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { ArrowLeft, ArrowRight, Check, Gift, User } from 'lucide-react'
import { Modal } from '@/ui'
import { useAuthStore } from '@/store/authStore.ts'
import { requestSignIn } from '@/features/auth/requestSignIn.ts'
import { langPathPrefix } from '@/i18n/langPath.ts'
import { StreakFrame } from '@/features/profile/StreakFrame.tsx'
import { EventCountdown } from './EventCountdown.tsx'
import { claimCosmeticEvent, eventAwardedItems, eventDescription, eventGroups, eventTitle, formatEventDates, type CosmeticChoices, type CosmeticEvent, type CosmeticEventItem } from './api.ts'
import { BundleChoices } from './BundleChoices.tsx'
import { localizedText } from './assets.ts'
import { COSMETICS_CHANGED, useCosmeticsStore } from './store.ts'

// The profile's Appearance section, with the received portrait already open when there is one.
const appearanceLink = (prefix: string, slug?: string | null) => `/${prefix}account${slug ? `?cosmetic=${encodeURIComponent(slug)}` : ''}#appearance`

export function DropModal({ event, onClose, preview = false }: { event: CosmeticEvent; onClose: () => void; preview?: boolean }) {
  const { t, i18n } = useTranslation(), navigate = useNavigate(), id = useId()
  const userId = useAuthStore(s => s.session?.user.id ?? null)
  const [busy, setBusy] = useState(false), [receipt, setReceipt] = useState<CosmeticChoices | null>(null), [error, setError] = useState<string | null>(null)
  const [selection, setSelection] = useState<CosmeticChoices>({})
  const [confirming, setConfirming] = useState(false)
  const [bundleQuery, setBundleQuery] = useState(''), [bundleSection, setBundleSection] = useState<'available' | 'standby'>('available')
  const [inspection, setInspection] = useState<CosmeticEventItem | null>(null)
  const backRef = useRef<HTMLButtonElement>(null), contentRef = useRef<HTMLDivElement>(null)
  const artButtons = useRef(new Map<string, HTMLButtonElement>()), returnTo = useRef({ id: '', scroll: 0 })
  useEffect(() => { if (inspection) backRef.current?.focus({ preventScroll: true }) }, [inspection])
  const dates = formatEventDates(event, i18n.language), isClaimed = receipt !== null || !!event.claimedAt
  const chosen = isClaimed ? receipt ?? event.choices : selection
  const included = event.items.filter(i => i.selectionMode === 'included')
  const includedGroups = event.groups ? event.groups.filter(g => g.mode === 'all').map(group => ({ ...group, items: included.filter(i => i.groupSlug === group.slug) })) : [{ slug: 'included', title: {}, items: included }]
  const groups = eventGroups(event).filter(g => g.mode === 'one').map(g => ({ ...g, options: event.items.filter(i => (i.groupSlug ?? i.kind) === g.slug && i.selectionMode === 'choice') }))
  const bundleGroups = event.groups?.filter(g => g.mode === 'bundle') ?? []
  const ready = groups.every(group => group.options.some(option => option.id === chosen[group.slug])) && bundleGroups.every(group => group.bundles?.some(bundle => bundle.available !== false && bundle.slug === chosen[group.slug]))
  const inspectedGroup = inspection ? groups.find(group => group.options.some(option => option.id === inspection.id)) : undefined
  const portrait = eventAwardedItems(event, chosen).find(i => i.kind === 'avatar') ?? (!isClaimed ? event.items.find(i => i.kind === 'avatar') : undefined)
  const inspectedBundle = inspection?.kind === 'frame' ? bundleGroups.flatMap(group => group.bundles ?? []).find(bundle => bundle.items.includes(inspection.id)) : undefined
  const framePortrait = inspectedBundle ? event.items.find(item => item.kind === 'avatar' && inspectedBundle.items.includes(item.id)) : portrait
  const name = (item: CosmeticEventItem) => localizedText(item.name, i18n.language) || t(`cosmetic_kind_${item.kind}`)
  function choose(group: string, value: string) { setSelection(previous => ({ ...previous, [group]: value })); setError(null); setConfirming(false) }
  function inspect(item: CosmeticEventItem) {
    returnTo.current = { id: item.id, scroll: contentRef.current?.parentElement?.scrollTop ?? 0 }
    setInspection(item)
  }
  function back() {
    setInspection(null)
    requestAnimationFrame(() => {
      if (contentRef.current?.parentElement) contentRef.current.parentElement.scrollTop = returnTo.current.scroll
      artButtons.current.get(returnTo.current.id)?.focus({ preventScroll: true })
    })
  }
  async function claim() {
    if (preview || !userId || busy || isClaimed || event.state !== 'active' || !ready) return
    setBusy(true); setError(null)
    const result = await claimCosmeticEvent(event.slug, selection)
    if (useAuthStore.getState().session?.user.id !== userId) return
    if (!result.error) {
      setReceipt(result.choices ?? selection)
      await useCosmeticsStore.getState().refresh(userId, true)
      window.dispatchEvent(new Event(COSMETICS_CHANGED))
    } else {
      setError(result.error === 'unavailable' ? 'cosmetic_claim_unavailable' : 'cosmetic_claim_error')
      if (result.error === 'unavailable') await useCosmeticsStore.getState().refresh(userId, true)
    }
    setBusy(false)
  }
  return <Modal open onClose={inspection ? back : onClose} title={inspection ? name(inspection) : eventTitle(event, i18n.language)} size={inspection?.kind === 'banner' || !inspection && bundleGroups.length > 0 ? '4xl' : '2xl'} className="cosmetic-drop-modal">
    {inspection ? <div className="cosmetic-art-view">
      <button ref={backRef} type="button" className="appearance-back" onClick={back}><ArrowLeft size={16} aria-hidden="true" />{t('cosmetic_art_back')}</button>
      <figure className={inspection.kind === 'banner' ? 'is-banner' : inspection.kind === 'frame' && framePortrait ? 'is-frame' : undefined}>{inspection.kind === 'frame' && framePortrait ? <StreakFrame tier={null} frameMode="custom" frameCosmeticId={inspection.id}><img className="cosmetic-frame-zoom-portrait" src={framePortrait.assetPath} alt={name(framePortrait)} width={240} height={240} /></StreakFrame> : <img src={inspection.assetPath} alt={name(inspection)} width={inspection.kind === 'banner' ? 1920 : 512} height={inspection.kind === 'banner' ? 640 : 512} />}<figcaption>{name(inspection)}</figcaption></figure>
      {inspectedGroup && !isClaimed && !busy && (userId || preview) && <button type="button" className="site-primary cosmetic-art-choose" onClick={() => { choose(inspectedGroup.slug, inspection.id); back() }}><Check size={16} aria-hidden="true" />{t('cosmetic_art_choose')}</button>}
    </div> : <div className="cosmetic-drop-body" ref={contentRef}>
      <p className="account-eyebrow">{t(event.endsAt ? 'cosmetic_limited_edition' : 'cosmetic_permanent_edition')}</p>
      <p className="cosmetic-drop-intro">{eventDescription(event, i18n.language)}</p>
      {bundleGroups.length > 0 && <BundleChoices groups={bundleGroups} items={event.items} choices={chosen} disabled={busy || isClaimed || !userId && !preview} claimed={isClaimed} choose={choose} inspect={inspect} query={bundleQuery} onQuery={setBundleQuery} section={bundleSection} onSection={setBundleSection} registerArt={(id, node) => { if (node) artButtons.current.set(id, node); else artButtons.current.delete(id) }} />}
      <div className="cosmetic-choice-groups">
        {groups.map(group => <fieldset key={group.slug} className="cosmetic-choice-group">
          <legend>{localizedText(group.title, i18n.language) || t(`cosmetic_${isClaimed ? 'selected' : 'choose'}_${group.options[0]?.kind ?? 'avatar'}`)}</legend>
          <div className="cosmetic-choice-grid">{group.options.filter(option => !isClaimed || option.id === chosen[group.slug]).map(option => <article key={option.id} className={'cosmetic-choice' + (chosen[group.slug] === option.id ? ' is-selected' : '')}>
            <button type="button" className={'cosmetic-art-inspect' + (option.kind === 'banner' ? ' is-banner' : '')} aria-label={t('cosmetic_art_view', { name: name(option) })} onClick={() => inspect(option)} ref={node => { if (node) artButtons.current.set(option.id, node); else artButtons.current.delete(option.id) }}>
            {option.kind === 'avatar' ? <img className="cosmetic-option-avatar" src={option.assetPath} alt="" width={512} height={512} />
              : option.kind === 'banner' ? <img className="cosmetic-option-banner" src={option.assetPath} alt="" width={1920} height={640} />
                : <StreakFrame tier={null} frameMode="custom" frameCosmeticId={option.id}>{portrait ? <img className="cosmetic-option-frame-avatar" src={portrait.assetPath} alt="" width={512} height={512} /> : <span className="cosmetic-option-placeholder"><User size={36} aria-hidden="true" /></span>}</StreakFrame>}
            </button>
            <label className="cosmetic-choice-caption"><input type="radio" name={`${id}-${group.slug}`} value={option.id} checked={chosen[group.slug] === option.id} disabled={busy || isClaimed || !userId && !preview} onChange={() => choose(group.slug, option.id)} /><span>{name(option)}</span></label>
          </article>)}</div>
        </fieldset>)}
      </div>
      {includedGroups.map(group => group.items.length > 0 && <section key={group.slug} className="cosmetic-included-group">
        {localizedText(group.title, i18n.language) && <h3>{localizedText(group.title, i18n.language)}</h3>}
        {group.items.map(item => <div className="cosmetic-included" key={item.id}>
        <button type="button" className="cosmetic-art-inspect" aria-label={t('cosmetic_art_view', { name: name(item) })} onClick={() => inspect(item)} ref={node => { if (node) artButtons.current.set(item.id, node); else artButtons.current.delete(item.id) }}>
        {item.kind === 'frame' ? <StreakFrame tier={null} frameMode="custom" frameCosmeticId={item.id}>{portrait ? <img className="cosmetic-included-avatar" src={portrait.assetPath} alt="" width={512} height={512} /> : <span className="cosmetic-option-placeholder"><User size={24} aria-hidden="true" /></span>}</StreakFrame> : <img src={item.assetPath} alt="" width={64} height={64} />}
        </button>
        <div><strong>{name(item)}</strong><p>{t('cosmetic_included_hint')}</p></div>
        {isClaimed && <Check size={18} aria-hidden="true" />}
      </div>)}</section>)}
      <p className="cosmetic-drop-window">{event.endsAt ? t('cosmetic_drop_window', dates) : t('cosmetic_drop_permanent')}</p>
      {!isClaimed && <EventCountdown event={event} />}
      {groups.length > 0 && <p className="cosmetic-drop-note">{t(isClaimed ? 'cosmetic_choice_saved' : 'cosmetic_event_choice_rule')}</p>}
      <p className="cosmetic-drop-note">{t('cosmetic_permanent_hint')}</p>
      {bundleGroups.length > 0 && !isClaimed && <p className="cosmetic-bundle-rule">{t('cosmetic_bundle_once')}</p>}
      {confirming && !isClaimed && <div className="cosmetic-bundle-confirm" role="status"><strong>{bundleGroups.map(group => localizedText(group.bundles?.find(bundle => bundle.slug === chosen[group.slug])?.title, i18n.language)).filter(Boolean).join(' · ')}</strong><p>{t('cosmetic_bundle_confirm_hint')}</p><button type="button" className="account-button" disabled={busy} onClick={() => setConfirming(false)}>{t('cosmetic_bundle_keep_browsing')}</button></div>}
      {error && <p role="alert" className="cosmetic-drop-error">{t(error)}</p>}
      {preview ? <p className="cosmetic-drop-state">{t('cosmetic_admin_preview_hint')}</p> : isClaimed ? <div className="cosmetic-drop-success" role="status"><p><Check size={17} aria-hidden="true" />{t('cosmetic_claim_success')}</p><button type="button" className="site-primary" onClick={() => { onClose(); navigate(appearanceLink(langPathPrefix(i18n.language), portrait?.appearanceSlug)) }}>{t('cosmetic_customize')}<ArrowRight size={16} aria-hidden="true" /></button></div>
        : bundleSection === 'standby' ? null : event.state === 'active' ? <button type="button" className="site-primary cosmetic-claim" disabled={busy || !!userId && !ready} onClick={userId ? () => { if (bundleGroups.length > 0 && !confirming) setConfirming(true); else void claim() } : () => { onClose(); requestAnimationFrame(requestSignIn) }}>{t(busy ? 'cosmetic_claiming' : userId ? bundleGroups.length > 0 ? confirming ? 'cosmetic_bundle_confirm' : 'cosmetic_bundle_claim' : 'cosmetic_claim' : 'cosmetic_signin_claim')}<Gift size={17} aria-hidden="true" /></button>
          : <p className="cosmetic-drop-state">{t(event.state === 'scheduled' ? 'cosmetic_scheduled' : 'cosmetic_ended')}</p>}
    </div>}
  </Modal>
}
