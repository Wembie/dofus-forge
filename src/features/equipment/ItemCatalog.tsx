import { lazy, memo, startTransition, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ArrowRight, ChartNoAxesColumn, Check, Crown, Pin, Search, SlidersHorizontal, Star } from 'lucide-react'
import { PRYSMA_SLOT, recompute, useBuildStore, type SlotId } from '@/store/buildStore.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { useToastStore } from '@/store/toastStore.ts'
import { useFavorites } from '@/store/useFavorites.ts'
import { Modal, StatFilter, normalizeSearch, slotToastIcon } from '@/ui'
import { playEquip, playDenied } from '@/lib/sound.ts'
import { pinSlotForForge } from '@/features/optimizer/forgeConfig.ts'
import type { AppItem, AppSet } from '@/data/loaders.ts'
import { isObtainable, type SlotConfig } from './slotConfig.ts'
import { matchesSlot, matchesStatFilter, levelCap, changeLevelRange, catalogBlock, isAttackEffect } from './catalogFilters.ts'
import { STAT_META, isIgnored } from './statDisplay.ts'
import { ItemFactsList, useHoverIntent } from './ItemFacts.tsx'
import { ImpactDeltas, ImpactSummary } from './ImpactDeltas.tsx'
import { useInfiniteList } from './useInfiniteList.ts'
import './catalog.css'
import { track } from '@/lib/analytics.ts'

const SetDetailModal = lazy(() => import('./SetDetailModal.tsx').then(m => ({ default: m.SetDetailModal })))

type Props = {
  slot:           SlotConfig
  slotId:         SlotId
  onClose:        () => void
  onAfterEquip?:  (slotId: SlotId) => void
}

const LEVELS = [0, 20, 40, 60, 80, 100, 120, 140, 160, 180, 200]
const PAGE_SIZE = 20
type SortKey = 'level-desc' | 'level-asc' | 'name-az'

/** Picks a piece for one slot. Cards read in full without a click (effects,
 * weapon attack, spell effects, ability, lore, set, favourite) and equip on
 * click; beside them, what the hovered or inspected piece changes in the
 * build before equipping it. */
export function ItemCatalog({ slot, slotId, onClose, onAfterEquip }: Props) {
  const { t } = useTranslation()
  const equipment = useDataStore(s => s.equipment)
  const sets      = useDataStore(s => s.sets)
  const equipped  = useBuildStore(s => s.equipped)
  const runes     = useBuildStore(s => s.runes)
  const level     = useBuildStore(s => s.level)
  const equipItem = useBuildStore(s => s.equipItem)
  const addToast  = useToastStore(s => s.addToast)
  const favorites = useFavorites()
  // useFavorites returns a new object every render; the list must only follow isFav, or every
  // render (a hover, a toast) rebuilds it and the infinite list jumps back to the top.
  const isFav = favorites.isFav

  const [query, setQuery]         = useState('')
  const [range, setRange]         = useState({ min: 0, max: 200 })
  const [sort, setSort]           = useState<SortKey>('level-desc')
  const [setId, setSetId]         = useState('')
  const [type, setType]           = useState('')
  const [stats, setStats]         = useState<string[]>([])
  const [onlyFav, setOnlyFav]     = useState(false)
  const [legendary, setLegendary] = useState(false)
  const [selected, setSelected]   = useState<AppItem | null>(null)
  const [setModal, setSetModal]   = useState<AppSet | null>(null)
  const [continueDofus, setContinueDofus] = useState(true)
  const [coarsePointer] = useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches)
  const [showFilters, setShowFilters]     = useState(false)
  const detailRef = useRef<HTMLHeadingElement>(null)
  const lastItem  = useRef<HTMLButtonElement | null>(null)
  const scroller  = useRef<HTMLDivElement>(null)
  const aside     = useRef<HTMLElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  // "/" jumps back to the search box from anywhere in the catalog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return
      e.preventDefault()
      searchRef.current?.focus()
      searchRef.current?.select()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const byId       = useMemo(() => new Map((equipment ?? []).map(it => [it.ankama_id, it])), [equipment])
  const setById    = useMemo(() => new Map((sets ?? []).map(s => [s.ankama_id, s])), [sets])
  const candidates = useMemo(() => (equipment ?? []).filter(it => matchesSlot(it, slot) && isObtainable(it)), [equipment, slot])
  const options = useMemo(() => ({
    types: [...new Set(candidates.map(it => it.type))].sort(),
    stats: [...new Set(candidates.flatMap(it => it.effects.filter(e => !isAttackEffect(e) && !isIgnored(e.stat)).map(e => e.stat)))].sort(),
    sets: (sets ?? []).filter(s => candidates.some(it => it.set_id === s.ankama_id)).sort((a, b) => a.name.localeCompare(b.name)),
    legendary: candidates.some(it => it.legendary === true),
  }), [candidates, sets])

  // Only one Prysmaradite is worn, always in the first Dofus slot: the other
  // slots stop offering them once one is on.
  const prysmaWorn = Object.entries(equipped).some(([s, id]) => s.startsWith('dofus') && id != null && byId.get(id)?.type === 'Prysmaradite')
  const hidePrysma = slotId.startsWith('dofus') && slotId !== PRYSMA_SLOT && prysmaWorn
  // Typing must stay instant: the list follows the query at lower priority, and
  // names are normalized once per slot instead of once per item and keystroke.
  const deferredQuery = useDeferredValue(query)
  const names = useMemo(() => new Map(candidates.map(it => [it.ankama_id, normalizeSearch(it.name)])), [candidates])
  // Without that filter a star must not rebuild the list, which would scroll it back to the top.
  const favFilter = onlyFav ? isFav : null
  const list = useMemo(() => {
    const q = deferredQuery ? normalizeSearch(deferredQuery) : ''
    return candidates
    .filter(it =>
      !(hidePrysma && it.type === 'Prysmaradite') &&
      it.level >= range.min && it.level <= levelCap(range.max) &&
      (!setId || String(it.set_id) === setId) &&
      matchesStatFilter(it, stats) &&
      (!favFilter || favFilter(it.ankama_id)) &&
      (!legendary || it.legendary === true) &&
      (!q || names.get(it.ankama_id)!.includes(q)) &&
      (!type || it.type === type))
    .sort((a, b) => sort === 'name-az' ? a.name.localeCompare(b.name) : sort === 'level-asc' ? a.level - b.level : b.level - a.level)
  }, [candidates, names, deferredQuery, range, sort, setId, type, stats, favFilter, legendary, hidePrysma])
  const { visible, sentinel, more } = useInfiniteList(list, scroller, PAGE_SIZE)

  const worn    = byId.get(equipped[slotId] ?? -1)
  const block   = selected ? catalogBlock(selected, slotId, equipped, byId) : null
  const current = selected != null && equipped[slotId] === selected.ankama_id
  // equipItem always wears a Prysmaradite in the first Dofus slot; the piece there moves to this one.
  const targetOf = (item: AppItem): SlotId => slotId.startsWith('dofus') && item.type === 'Prysmaradite' ? PRYSMA_SLOT : slotId
  const target   = selected ? targetOf(selected) : slotId
  const replaced = target === slotId || equipped[target] != null ? worn : undefined
  const preview = useMemo(() => {
    if (!selected) return null
    const b = useBuildStore.getState()
    const nextEquipped = { ...equipped, [target]: selected.ankama_id }
    if (target !== slotId && equipped[target] != null) nextEquipped[slotId] = equipped[target]
    // Changing the piece drops the runes of that slot.
    const nextRunes = equipped[slotId] === selected.ankama_id ? runes : { ...runes, [slotId]: {} }
    return recompute(b.selectedClass, b.level, b.allocated, b.scrolled, nextEquipped, b._equipment, b._sets, nextRunes)
  }, [selected, slotId, target, equipped, runes])

  useEffect(() => { if (selected && innerWidth <= 700) detailRef.current?.focus() }, [selected])
  const hover = useHoverIntent<AppItem>(setSelected)

  const slotName  = t(`slot_${slotId}`)
  const typeLabel = (v: string) => t(`item_type_${v}`, { defaultValue: v })
  const blockedIn = (item: AppItem) => {
    const b = catalogBlock(item, slotId, equipped, byId)
    return b ? t(`slot_${b.slot}`) : null
  }

  function equip(item: AppItem, pin = false) {
    if (catalogBlock(item, slotId, equipped, byId)) { playDenied(); return }
    const to = targetOf(item)
    const toName = t(`slot_${to}`)
    if (pin) pinSlotForForge(to)
    if (equipped[slotId] === item.ankama_id) {
      if (pin) addToast(t('toast_pinned_only', { slot: toName, forge: t('optimizer_title') }), item.image_url ?? slotToastIcon(slotId))
      return
    }
    playEquip()
    addToast(t(pin ? 'toast_equipped_pinned' : 'toast_equipped', { slot: toName, item: item.name, forge: t('optimizer_title') }), item.image_url ?? slotToastIcon(slotId))
    if (onAfterEquip && (continueDofus || !slotId.startsWith('dofus'))) {
      // The catalog may stay open on the next slot: back to the list, not on the piece just equipped.
      back()
      onAfterEquip(equipped[to] == null ? to : slotId)
    } else onClose()
    // Equipping recomputes the whole build and re-renders every panel; as a
    // transition the catalog closes first instead of the click blocking on it.
    startTransition(() => { equipItem(slotId, item.ankama_id) })
    track('equip_item', { slot: to })
  }
  function inspect(item: AppItem, button: HTMLButtonElement) {
    lastItem.current = button
    setSelected(item)
  }
  function back() {
    // Only the detail panel goes away with the selection; elsewhere the focus stays put.
    const fromDetail = aside.current?.contains(document.activeElement)
    setSelected(null)
    if (fromDetail) requestAnimationFrame(() => lastItem.current?.focus())
  }
  function clear() {
    setQuery(''); setRange({ min: 0, max: 200 }); setSetId(''); setType(''); setStats([]); setOnlyFav(false); setLegendary(false)
  }
  const favCount = useMemo(() => candidates.filter(it => isFav(it.ankama_id)).length, [candidates, isFav])
  // Cards are memoized; they reach the latest handlers through this ref, so a
  // hover or a selection re-renders only the cards whose own props changed.
  const latest = useRef({ equip, inspect, setSelected, setSetModal, hover, toggleFav: favorites.toggle })
  latest.current = { equip, inspect, setSelected, setSetModal, hover, toggleFav: favorites.toggle }
  const actions = useMemo<CardActions>(() => ({
    equip:   (it, pin) => latest.current.equip(it, pin),
    inspect: (it, button) => latest.current.inspect(it, button),
    focus:   it => latest.current.setSelected(it),
    openSet: set => latest.current.setSetModal(set),
    enter:   it => latest.current.hover.enter(it),
    leave:   () => latest.current.hover.leave(),
    toggleFav: id => latest.current.toggleFav(id),
  }), [])
  const activeFilters = Number(range.min > 0 || range.max !== 200) + Number(!!setId) + stats.length + Number(onlyFav) + Number(legendary)

  return (
    <Modal open onClose={() => { if (setModal) setSetModal(null); else onClose() }} title={t('catalog_title', { slot: slotName.toLocaleLowerCase() })} size="full" className="catalog-dialog">
      <div className={'catalog-composition' + (selected ? ' has-selection' : '')}>
        <div className={'catalog-toolbar has-toggle' + (showFilters ? ' filters-open' : '')}>
          <div className="catalog-toolbar-main">
            <label className="catalog-search">
              <Search size={18} aria-hidden="true" />
              <span className="sr-only">{t('catalog_search_label')}</span>
              <input ref={searchRef} type="search" autoFocus placeholder={t('search_items')} value={query} onChange={e => setQuery(e.target.value)} aria-keyshortcuts="/" />
            </label>
            <button type="button" className="catalog-filter-toggle" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
              <SlidersHorizontal size={16} aria-hidden="true" />
              {t('catalog_filters')}
              {activeFilters > 0 && <span className="catalog-flag-count">{activeFilters}</span>}
            </button>
          </div>
          <div className="catalog-filters">
            <label>
              {t('a11y_level_min')}
              <select value={range.min} onChange={e => setRange(changeLevelRange(range, 'min', Number(e.target.value)))}>
                {LEVELS.map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <label>
              {t('a11y_level_max')}
              <select value={range.max} onChange={e => setRange(changeLevelRange(range, 'max', Number(e.target.value)))}>
                {LEVELS.map(n => <option key={n} value={n}>{n || t('catalog_level_any')}</option>)}
              </select>
            </label>
            <label>
              {t('catalog_sort')}
              <select value={sort} onChange={e => setSort(e.target.value as SortKey)}>
                <option value="level-desc">{t('sort_level_desc')}</option>
                <option value="level-asc">{t('sort_level_asc')}</option>
                <option value="name-az">{t('sort_name_az')}</option>
              </select>
            </label>
            <label className="catalog-filter-wide">
              {t('catalog_set')}
              <select value={setId} onChange={e => setSetId(e.target.value)}>
                <option value="">{t('elem_all')}</option>
                {options.sets.map(s => <option key={s.ankama_id} value={s.ankama_id}>{s.name}</option>)}
              </select>
            </label>
          </div>
          <div className="catalog-flags">
            <button type="button" aria-pressed={onlyFav} aria-label={t('a11y_favorites_only')} onClick={() => setOnlyFav(!onlyFav)}>
              <Star size={15} aria-hidden="true" />
              {t('catalog_favorites')}
              {favCount > 0 && <span className="catalog-flag-count">{favCount}</span>}
            </button>
            {options.legendary && (
              <button type="button" aria-pressed={legendary} onClick={() => setLegendary(!legendary)}>
                <Crown size={14} aria-hidden="true" />
                {t('catalog_legendary_only')}
              </button>
            )}
            <StatFilter stats={options.stats} selected={stats} onSelect={setStats} />
            <button type="button" onClick={clear}>{t('catalog_reset_filters')}</button>
          </div>
          {options.types.length > 1 && (
            <div className="catalog-types" role="group" aria-label={t('catalog_item_type')}>
              <button type="button" aria-pressed={!type} onClick={() => setType('')}>{t('elem_all')}</button>
              {options.types.map(v => (
                <button type="button" key={v} aria-pressed={type === v} onClick={() => setType(type === v ? '' : v)}>{typeLabel(v)}</button>
              ))}
            </div>
          )}
        </div>

        <section className="catalog-browse" aria-label={t('catalog_results')} ref={scroller}>
          <div className="catalog-results-heading">
            <span>{t('item_count', { count: list.length })}</span>
            <span>{t(coarsePointer ? 'quickfix_catalog_items_hint_touch' : 'catalog_items_hint', { forge: t('optimizer_title') })}</span>
          </div>
          <div className="catalog-grid">
            {visible.map(it => (
              <CatalogCard
                key={it.ankama_id}
                item={it}
                set={it.set_id != null ? setById.get(it.set_id) : undefined}
                blocked={blockedIn(it)}
                worn={equipped[slotId] === it.ankama_id}
                active={selected?.ankama_id === it.ankama_id}
                fav={favorites.isFav(it.ankama_id)}
                typeLabel={typeLabel(it.type)}
                actions={actions}
              />
            ))}
          </div>
          {!list.length && (
            <div className="catalog-empty">
              <h3>{t('no_items')}</h3>
              <p>{t('catalog_empty_hint')}</p>
              <button type="button" onClick={clear}>{t('catalog_reset_filters')}</button>
            </div>
          )}
          {more && <div ref={sentinel} className="catalog-sentinel" aria-hidden="true" />}
        </section>

        <aside ref={aside} className="catalog-inspection" aria-label={t('catalog_build_change')}>
          {!selected ? (
            <div className="catalog-now">
              <span className="catalog-kicker">{t('catalog_now_in', { slot: slotName.toLowerCase() })}</span>
              {worn ? (
                <div className="catalog-item-heading is-small">
                  {worn.image_url && <img src={worn.image_url} alt="" />}
                  <div>
                    <span>{t('catalog_level_upper', { level: worn.level })}</span>
                    <h3>{worn.name}</h3>
                    <p>{typeLabel(worn.type)}</p>
                  </div>
                </div>
              ) : <p className="catalog-now-empty">{t('catalog_empty_slot')}</p>}
              <p>{t('catalog_intro')}</p>
            </div>
          ) : (
            <>
              <button type="button" className="catalog-back" onClick={back}>
                <ArrowLeft size={17} />
                {t('catalog_back')}
              </button>
              <div className="catalog-item-heading">
                {selected.image_url && <img src={selected.image_url} alt="" />}
                <div>
                  <span>{t('catalog_level_upper', { level: selected.level })}</span>
                  <h3 tabIndex={-1} ref={detailRef}>{selected.name}</h3>
                  <p>{typeLabel(selected.type)}</p>
                </div>
              </div>
              {preview && <ImpactSummary preview={preview} />}
              <p className={'catalog-replaces' + (!current && replaced ? ' is-replacing' : '')}>
                {!current && replaced?.image_url && <img src={replaced.image_url} alt="" width={22} height={22} />}
                <span>{current ? t('catalog_is_worn') : replaced ? t('catalog_replaces', { name: replaced.name }) : t('catalog_fills_empty')}</span>
              </p>
              {selected.set_id != null && setById.get(selected.set_id) && (
                <button type="button" className="catalog-panel-set" onClick={() => setSetModal(setById.get(selected.set_id!)!)}>
                  {t('catalog_set_named', { name: setById.get(selected.set_id)!.name })}
                  <ArrowRight size={13} aria-hidden="true" />
                </button>
              )}
              <div className="catalog-mobile-facts"><ItemFactsList item={selected} /></div>
              <h4>{t('catalog_in_build')} <span>{t('catalog_now_with_piece')}</span></h4>
              {preview && <ImpactDeltas preview={preview} />}
              <p className="catalog-footnote">{t('catalog_footnote')}</p>
              {!!selected.conditions?.length && (
                <div className="catalog-conditions">
                  <h4>{t('catalog_conditions')}</h4>
                  {selected.conditions.map((c, i) => (
                    <p key={i}>{STAT_META[c.stat] ? t(STAT_META[c.stat].tKey) : c.stat} {c.operator} {c.value}</p>
                  ))}
                </div>
              )}
              <div className="catalog-equip">
                <p>
                  {current ? t('catalog_already_equipped')
                    : block ? t('catalog_occupied_in', { slot: t(`slot_${block.slot}`) })
                    : selected.level > level ? t('catalog_level_over')
                    : t('catalog_replaces_slot', { slot: t(`slot_${target}`).toLowerCase() })}
                </p>
                {slotId.startsWith('dofus') && onAfterEquip && (
                  <label>
                    <input type="checkbox" checked={continueDofus} onChange={e => setContinueDofus(e.target.checked)} />
                    {t('catalog_continue_next')}
                  </label>
                )}
                <button type="button" className="site-primary" disabled={!!block || current} onClick={() => equip(selected)}>
                  {current ? t('catalog_equipped') : t('catalog_equip_in', { slot: t(`slot_${target}`).toLowerCase() })}
                  <ArrowRight size={17} />
                </button>
              </div>
            </>
          )}
        </aside>
      </div>
      {setModal && <Suspense fallback={null}><SetDetailModal set={setModal} onClose={() => setSetModal(null)} onEquipAll={onClose} /></Suspense>}
    </Modal>
  )
}

type CardActions = {
  equip:     (item: AppItem, pin?: boolean) => void
  inspect:   (item: AppItem, button: HTMLButtonElement) => void
  focus:     (item: AppItem) => void
  openSet:   (set: AppSet) => void
  enter:     (item: AppItem) => void
  leave:     () => void
  toggleFav: (id: number) => void
}

type CardProps = {
  item: AppItem
  set?: AppSet
  blocked: string | null
  worn: boolean
  active: boolean
  fav: boolean
  typeLabel: string
  actions: CardActions
}

/** One result card. Memoized: a card with its full effect list costs dozens of
 * nodes, and only the hovered, selected or favourited ones need to change. */
const CatalogCard = memo(function CatalogCard({ item: it, set, blocked, worn: isWorn, active, fav, typeLabel, actions }: CardProps) {
  const { t } = useTranslation()
  return (
    <article
      className={'catalog-card' + (active ? ' is-selected' : '') + (isWorn ? ' is-equipped' : '') + (blocked ? ' is-blocked' : '')}
      onMouseEnter={() => actions.enter(it)}
      onMouseLeave={actions.leave}
      onContextMenu={e => { if (!blocked) { e.preventDefault(); actions.equip(it, true) } }}
    >
      <header className="catalog-card-head">
        <span className="catalog-card-art">
          {it.image_url && <img src={it.image_url} alt="" loading="lazy" decoding="async" />}
        </span>
        <div>
          <button
            type="button"
            className="catalog-result-open"
            aria-label={isWorn ? t('catalog_card_equipped', { name: it.name }) : blocked ? t('catalog_card_in', { name: it.name, slot: blocked }) : t('catalog_card_equip', { name: it.name })}
            aria-disabled={isWorn || !!blocked}
            onClick={() => actions.equip(it)}
            onFocus={e => { if (e.currentTarget.matches(':focus-visible')) actions.focus(it) }}
          >
            {it.name}
          </button>
          <small>{t('catalog_level_short', { level: it.level })} · {typeLabel}</small>
          {set && (
            <button type="button" className="catalog-set-link" onClick={() => actions.openSet(set)}>
              {set.name}
              <ArrowRight size={12} aria-hidden="true" />
            </button>
          )}
          {(isWorn || blocked) && (
            <span className="catalog-card-status">
              <Check size={12} aria-hidden="true" />
              {isWorn ? t('catalog_equipped') : t('catalog_already_in', { slot: blocked })}
            </span>
          )}
        </div>
        <span className="catalog-card-tools">
          <button type="button" className="catalog-favorite" aria-label={t('a11y_favorite', { name: it.name })} aria-pressed={fav}
            onClick={() => actions.toggleFav(it.ankama_id)}>
            <Star size={16} />
          </button>
          <button type="button" className="catalog-card-inspect" aria-label={t('catalog_see_change', { name: it.name })}
            title={t('catalog_see_change_title')} onClick={e => actions.inspect(it, e.currentTarget)}>
            <ChartNoAxesColumn size={16} />
          </button>
          {!blocked && (
            <button type="button" className="catalog-card-pin" aria-label={t('catalog_card_pin', { name: it.name, forge: t('optimizer_title') })}
              title={t('catalog_pin_title', { forge: t('optimizer_title') })} onClick={() => actions.equip(it, true)}>
              <Pin size={16} />
            </button>
          )}
        </span>
      </header>
      <div className="catalog-card-facts"><ItemFactsList item={it} /></div>
      <footer className="catalog-card-cta" aria-hidden="true">
        {isWorn ? t('catalog_equipped') : blocked ? t('catalog_already_equipped_in', { slot: blocked }) : <>{t('equip_item')} <ArrowRight size={13} /></>}
      </footer>
    </article>
  )
})
