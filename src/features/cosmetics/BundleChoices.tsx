import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { CosmeticBundle, CosmeticChoices, CosmeticEventItem, CosmeticRewardGroup } from './api.ts'
import { localizedText } from './assets.ts'

export function BundleChoices({ groups, items, choices, disabled, claimed, choose, inspect, registerArt, query, onQuery, section, onSection }: {
  groups: CosmeticRewardGroup[]; items: CosmeticEventItem[]; choices: CosmeticChoices
  disabled: boolean; claimed: boolean; choose: (group: string, value: string) => void; inspect: (item: CosmeticEventItem) => void
  registerArt: (id: string, node: HTMLButtonElement | null) => void
  query: string; onQuery: (value: string) => void; section: 'available' | 'standby'; onSection: (value: 'available' | 'standby') => void
}) {
  const { t, i18n } = useTranslation(), id = useId()
  const title = (bundle: CosmeticBundle) => localizedText(bundle.title, i18n.language)
  const standby = groups.flatMap(g => g.bundles ?? []).filter(b => b.available === false)
  const visible = (group: CosmeticRewardGroup) => (group.bundles ?? []).filter(bundle => claimed ? bundle.slug === choices[group.slug] : (bundle.available === false ? 'standby' : 'available') === section && title(bundle).toLocaleLowerCase(i18n.language).includes(query.toLocaleLowerCase(i18n.language)))
  return <div className="cosmetic-bundles">
    {!claimed && standby.length > 0 && <div className="cosmetic-bundle-sections" role="group" aria-label={t('cosmetic_bundle_sections')}><button type="button" aria-pressed={section === 'available'} onClick={() => onSection('available')}>{t('cosmetic_bundle_available')}</button><button type="button" aria-pressed={section === 'standby'} onClick={() => onSection('standby')}>{t('cosmetic_bundle_standby', { count: standby.length })}</button></div>}
    {!claimed && <label className="cosmetic-bundle-search">{t('cosmetic_bundle_search')}<input type="search" value={query} onChange={e => onQuery(e.target.value)} /></label>}
    {groups.map(group => <fieldset key={group.slug} className="cosmetic-choice-group">
      <legend>{!claimed && section === 'standby' ? t('cosmetic_bundle_standby_title') : localizedText(group.title, i18n.language) || t('cosmetic_bundle_choose')}</legend>
      <div className="cosmetic-bundle-grid">{visible(group).map(bundle => {
        if (bundle.available === false) return <article key={bundle.slug} className="cosmetic-bundle is-standby"><h3>{title(bundle)}</h3><p>{localizedText(bundle.description, i18n.language)}</p><span>{t('cosmetic_bundle_not_claimable')}</span></article>
        const members = items.filter(item => bundle.items.includes(item.id)), portrait = members.find(item => item.kind === 'avatar'), banner = members.find(item => item.kind === 'banner'), frame = members.find(item => item.kind === 'frame')
        return <article key={bundle.slug} className={'cosmetic-bundle' + (choices[group.slug] === bundle.slug ? ' is-selected' : '')}>
          {banner && <button type="button" ref={node => registerArt(banner.id, node)} className="cosmetic-art-inspect cosmetic-bundle-banner" aria-label={t('cosmetic_art_view', { name: localizedText(banner.name, i18n.language) })} onClick={() => inspect(banner)}><img src={banner.assetPath} alt="" width={1920} height={640} loading="lazy" /></button>}
          <div className="cosmetic-bundle-identity">
            {portrait && <button type="button" ref={node => registerArt(portrait.id, node)} className="cosmetic-art-inspect cosmetic-bundle-avatar" aria-label={t('cosmetic_art_view', { name: localizedText(portrait.name, i18n.language) })} onClick={() => inspect(portrait)}>
              <img src={portrait.assetPath} alt="" width={512} height={512} loading="lazy" />
            </button>}
            <label className="cosmetic-choice-caption"><input type="radio" name={id + '-' + group.slug} checked={choices[group.slug] === bundle.slug} value={bundle.slug} disabled={disabled} onChange={() => choose(group.slug, bundle.slug)} /><strong>{title(bundle)}</strong></label>
          </div>
          <div className="cosmetic-bundle-details"><span>{t('cosmetic_bundle_contents', { count: members.length })}</span>{frame && <button type="button" ref={node => registerArt(frame.id, node)} onClick={() => inspect(frame)}>{t('cosmetic_bundle_view_frame')}</button>}</div>
        </article>
      })}</div>
      {!visible(group).length && <p className="cosmetic-drop-note">{t('cosmetic_bundle_no_match')}</p>}
    </fieldset>)}
  </div>
}
