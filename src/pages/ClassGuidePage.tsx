import { useState, type CSSProperties, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, Link, useLoaderData, type LinksFunction, type LoaderFunctionArgs } from 'react-router'
import { ArrowRight, ChevronDown, Hammer, Heart, Star, Sword, User } from 'lucide-react'
import { langFromPath, langPathPrefix, langPathRootSegment } from '@/i18n/langPath.ts'
import { usePageSeo, pageOgImage, type SeoLang } from '@/seo/useSeoMeta.ts'
import { DOFUS_GAME_VERSION, DOFUS_PATCH } from '@/data/gameVersion.ts'
import CLASS_NAMES from '../../public/data/class-names.json'
import { Breadcrumbs, JsonLd } from '@/seo/JsonLd.tsx'
import { CLASS_DATA } from '@/features/class-picker/classData.ts'
import { useClassName } from '@/features/class-picker/useClassName.ts'
import { Actions, GoLink, Reading, SectionHead } from '@/features/reading/Reading.tsx'
import { CLASS_GUIDE_DATES, GUIDE_AUTHOR, articleLd } from '@/features/reading/guides.ts'
import { TableScroll } from '@/features/reading/TableScroll.tsx'
import { ELEM_COLOR, fmtRange } from '@/features/spells/spellCalc.ts'
import { statIconUrl } from '@/features/equipment/statDisplay.ts'
import { loadClassGuide, type ClassGuide } from '@/data/classGuide.server.ts'
import { loadClassBuildGuide } from '@/data/setPages.server.ts'
import { GUIDE_ELEMENTS, type GuideElement } from '@/data/setGuide.ts'
import { SetCard } from '@/features/set-guide/SetGuideUI.tsx'
import { usePublicBuilds } from '@/features/set-guide/usePublicBuilds.ts'
import { ELEMENT_ICON, ELEMENT_STAT_KEY, setPath } from '@/features/set-guide/setGuideLinks.ts'
import type { DamageElement, SpellSummary } from '@/features/class-guide/analysis.ts'
import '@/features/reading/table.css'
import '@/features/class-guide/class-guide.css'

// The page's h1 is set in Alegreya: start the font with the HTML instead of after
// layout (scoped to this route, not a site-wide preload).
export const links: LinksFunction = () => [
  { rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/alegreya/Alegreya-v04.woff2', crossOrigin: 'anonymous' },
]

// Runs at build time for every prerendered guide; client navigations read
// the resulting .data file, so the whole guide is in the HTML from the start.
export async function loader({ params, request }: LoaderFunctionArgs) {
  const lang = langFromPath(new URL(request.url).pathname)
  const classId = params.classId ?? ''
  const guide = await loadClassGuide(lang, classId)
  return guide && { ...guide, ...await loadClassBuildGuide(lang, classId) }
}

type Guide = ClassGuide & Awaited<ReturnType<typeof loadClassBuildGuide>>

/**
 * Per-class guide, built only from the game's data and the site's own: how
 * Ankama presents the class (roles, complexity), which element its spells
 * favour at each level, the sets for each element by level, every
 * base/variant spell pair with its unlock level, community builds and, when
 * someone who plays the class wrote them, their notes. Prerendered and
 * crawlable; regenerated with every game patch.
 */
export function ClassGuidePage() {
  const { classId } = useParams<{ classId: string }>()
  const guide = useLoaderData<typeof loader>() as Guide | null
  const { t, i18n } = useTranslation()
  const prefix = langPathPrefix(i18n.language)
  const homePath = `/${langPathRootSegment(i18n.language)}`
  const lang = i18n.language.slice(0, 2) as SeoLang

  const classInfo = guide ? CLASS_DATA.find(c => c.id === classId) : undefined
  const className = guide?.className ?? ''
  const builds = usePublicBuilds(guide?.builds)
  const seoTitle = classInfo ? t('class_guide_seo_title', { class: className, patch: DOFUS_PATCH }) : undefined
  const seoDescription = classInfo ? t('class_guide_seo_description', { class: className, patch: DOFUS_PATCH }) : undefined

  usePageSeo(lang, `classes/${classId ?? ''}`, {
    title: seoTitle,
    description: seoDescription,
    noindex: !classInfo,
    image: classInfo && classId ? pageOgImage(lang, 'class', classId, DOFUS_GAME_VERSION) : undefined,
  })

  if (!classInfo || !guide) {
    return (
      <Reading kicker={t('reading_kicker_class')} title={t('class_guide_not_found')}>
        <Actions><GoLink to={homePath} primary>{t('app_title')}</GoLink></Actions>
      </Reading>
    )
  }

  const plannerPath = `${homePath}?class=${classInfo.id}`
  const own = (GUIDE_ELEMENTS as readonly string[]).includes(classInfo.element) ? (classInfo.element as GuideElement) : null
  // The class's own element leads; the others follow in the usual order.
  const elements = own ? [own, ...GUIDE_ELEMENTS.filter(e => e !== own)] : [...GUIDE_ELEMENTS]
  const bracketLabel = (min: number, max: number) => (min === max ? t('sets_bracket_single', { level: min }) : t('sets_bracket_range', { min, max }))
  const and = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${t('class_guide_and')} ${items.at(-1)}`)
  const elName = (el: string) => t(`elem_${el}`)
  const counted = (counts: Partial<Record<string, number>>, key: (el: string) => string) => Object.entries(counts)
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
    .map(([el, n]) => `${t(key(el))} (${n})`)
    .join(', ')
  const buildElements = countBy(guide.builds.flatMap(b => b.elements))
  const otherNames = lang === 'es' || lang === 'pt' ? alsoKnownAs(classInfo.id, className) : ''
  const modified = [CLASS_GUIDE_DATES.modified, guide.dataDate ?? ''].sort().at(-1)!
  const top200 = guide.levels.at(-1)
  const levelColumns = DAMAGE_ORDER.filter(el => guide.levels.some(r => r.elements.some(e => e.element === el)))
  const variantLevels = guide.pairs.map(([, v]) => v.unlock).filter((n): n is number => n != null)

  const faq = faqItems({ t, guide, className, own, and, elName, buildElements, counted })
  const toc = [
    ...(guide.official ? [{ id: 'overview', label: t('class_guide_nav_overview') }] : []),
    { id: 'element', label: t('class_guide_nav_element') },
    ...(guide.gear && guide.gear.elements.length > 0 ? [{ id: 'gear', label: t('class_guide_nav_gear') }] : []),
    { id: 'stuff', label: t('class_guide_nav_stuff') },
    ...(guide.classSets.length > 0 ? [{ id: 'class-sets', label: t('class_guide_nav_class_sets') }] : []),
    { id: 'spells', label: t('class_guide_nav_spells') },
    ...(guide.patch ? [{ id: 'patch', label: t('class_guide_nav_patch', { patch: guide.patch.patch }) }] : []),
    ...(guide.notes ? [{ id: 'notes', label: t('class_guide_nav_notes') }] : []),
    { id: 'community-builds', label: t('class_guide_nav_builds') },
    ...(faq.length > 0 ? [{ id: 'faq', label: t('class_guide_nav_faq') }] : []),
  ]
  const date = (iso: string) => new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))

  return (
    <Reading
      className="rd-class"
      before={
        <div className="rd-crumbs">
          <Breadcrumbs crumbs={[
            { label: t('app_title'), to: homePath },
            { label: className, to: `/${prefix}classes/${classInfo.id}` },
          ]} />
        </div>
      }
      kicker={t('reading_kicker_class')}
      title={
        <span className="rd-class-title" data-element={own ?? undefined}>
          <img src={classInfo.imageUrl} alt="" width={72} height={72} />
          {t('class_guide_heading', { class: className })}
          {/* Invisible between flex items; keeps the text "Feca guide Strength", not "Feca guideStrength". */}
          {' '}
          <span className="rd-element">{t(own ? ELEMENT_STAT_KEY[own] : 'elem_neutral')}</span>
        </span>
      }
      intro={
        <>
          <p>
            {t('class_guide_intro', { class: className, patch: DOFUS_PATCH })}
            {otherNames && <> {t('class_guide_other_names', { names: otherNames })}</>}
          </p>
          <p className="rd-byline">
            {t('guide_by')} <Link to={`/${prefix}u/${GUIDE_AUTHOR.username}`}>{GUIDE_AUTHOR.name}</Link>
            <span aria-hidden="true"> · </span>
            <time dateTime={modified}>{t('guide_updated', { date: date(modified) })}</time>
            <span aria-hidden="true"> · </span>
            {t('workshop_game_data', { version: guide.gameVersion ?? DOFUS_GAME_VERSION })}
          </p>
          <JsonLd data={articleLd({
            path: `classes/${classInfo.id}`, lang, headline: seoTitle ?? className, description: seoDescription ?? '',
            published: CLASS_GUIDE_DATES.published, modified,
          })} />
          <Actions>
            <GoLink to={plannerPath} primary><Hammer size={17} aria-hidden="true" />{t('class_guide_cta', { class: className })}</GoLink>
          </Actions>
        </>
      }
      toc={toc}
    >
      <nav className="rd-class-switch" aria-label={t('reading_other_classes')}>
        {CLASS_DATA.map(c => (
          <ClassSwitchLink key={c.id} id={c.id} image={c.imageUrl} current={c.id === classInfo.id} prefix={prefix} />
        ))}
      </nav>

      {guide.official && (
        <section id="overview" className="rd-section">
          <SectionHead>{t('class_guide_overview_title', { class: className })}</SectionHead>
          <p className="rd-lead">
            <b>{guide.official.title}</b>
            <span aria-hidden="true"> · </span>
            {t('class_guide_complexity', { n: guide.official.complexity })}
          </p>
          <RichText text={guide.official.gameplay} />
          {guide.official.description && <p>{guide.official.description}</p>}
          <h3 className="rd-sub">{t('class_guide_roles_title')}</h3>
          <ol className="rd-bars cg-roles">
            {guide.official.roles.map(r => (
              <li key={r.id} title={r.description}>
                <span>{r.name}</span>
                <em><i style={{ width: `${r.value / guide.official!.roleMax * 100}%` }} /></em>
                <b>{r.value}</b>
              </li>
            ))}
          </ol>
          {guide.official.roles.some(r => r.highlight) && (
            <ul className="cg-highlights">
              {guide.official.roles.filter(r => r.highlight).map(r => (
                <li key={r.id}><b>{r.name}.</b> {r.highlight}</li>
              ))}
            </ul>
          )}
          <p className="rd-formula-note">{t('class_guide_official_note', { version: guide.gameVersion ?? DOFUS_GAME_VERSION })}</p>
        </section>
      )}

      <section id="element" className="rd-section">
        <SectionHead>{t('class_guide_which_element', { class: className, patch: DOFUS_PATCH })}</SectionHead>
        {Object.keys(guide.elementCounts).length > 0 && (
          <p className="rd-lead">
            {t('class_guide_spell_elements', { class: className, list: counted(guide.elementCounts, el => `elem_${el}`) })}
            {buildElements.size > 0 && <> {t('class_guide_build_elements', { list: counted(Object.fromEntries(buildElements), el => ELEMENT_STAT_KEY[el as GuideElement]) })}</>}
          </p>
        )}
        {guide.levels.length > 0 && (
          <>
            <h3 className="rd-sub">{t('class_guide_levels_title', { class: className })}</h3>
            <TableScroll label={t('class_guide_levels_title', { class: className })}>
              <table className="rd-table cg-levels">
                <thead>
                  <tr>
                    <th scope="col">{t('class_guide_col_level')}</th>
                    {levelColumns.map(el => (
                      <th key={el} scope="col"><i className="cg-dot" style={{ background: ELEM_COLOR[el] }} aria-hidden="true" />{elName(el)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {guide.levels.map(row => (
                    <tr key={row.level}>
                      <th scope="row">{row.level}</th>
                      {levelColumns.map(el => {
                        const cell = row.elements.find(e => e.element === el)
                        const lead = row.leaders.includes(el)
                        return (
                          <td key={el} className={lead ? 'is-lead' : undefined}>
                            {cell ? <>{lead ? <b>{cell.spells}</b> : cell.spells}<small>{t('class_guide_per_ap', { n: cell.bestPerAp })}</small></> : '–'}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
            <p className="rd-formula-note">{t('class_guide_levels_note')}</p>
            {top200 && top200.leaders.length > 0 && (
              <p className="rd-example">
                <b>{t('class_guide_at_200')}</b>
                {top200.leaders.length === 1
                  ? t('class_guide_at_200_one', { class: className, element: elName(top200.leaders[0]) })
                  : t('class_guide_at_200_tie', { class: className, elements: and(top200.leaders.map(elName)) })}
              </p>
            )}
          </>
        )}
      </section>

      {guide.gear && guide.gear.elements.length > 0 && (
        <GearSection gear={guide.gear} className={className} own={own} homePath={homePath} date={date} />
      )}

      <section id="stuff" className="rd-section">
        <SectionHead>{t('class_guide_stuff_title', { class: className })}</SectionHead>
        <p className="rd-lead">{t('class_guide_elements_note')}</p>
        <div className="rd-elements">
          {elements.map(el => (
            <article key={el} data-element={el} className="rd-element-panel">
              <div className="rd-element-head">
                <img src={statIconUrl(ELEMENT_ICON[el])} alt="" width={20} height={20} loading="lazy" decoding="async" />
                <h3>{t('class_guide_element_build', { class: className, stat: t(ELEMENT_STAT_KEY[el]), element: t(`elem_${el}`) })}</h3>
                {el === own && <span className="rd-main">{t('class_guide_element_main')}</span>}
              </div>
              <dl>
                {guide.byElement[el].map(b => (
                  <div key={b.min}>
                    <dt>{bracketLabel(b.min, b.max)}</dt>
                    <dd>
                      {b.sets.map(s => (
                        <Link key={s.id} to={setPath(i18n.language, s.slug)}>
                          {s.icon && <img src={s.icon} alt="" width={22} height={22} loading="lazy" decoding="async" />}
                          <span>{s.name}</span>
                          <small>{s.level}</small>
                        </Link>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
              <Link className="rd-element-cta" to={plannerPath}>
                <Hammer size={15} aria-hidden="true" />
                {t('class_guide_element_cta', { class: className, element: t(ELEMENT_STAT_KEY[el]) })}
              </Link>
            </article>
          ))}
        </div>
      </section>

      {guide.classSets.length > 0 && (
        <section id="class-sets" className="rd-section">
          <SectionHead>{t('class_guide_class_sets_title', { class: className })}</SectionHead>
          <p className="rd-lead">{t('class_guide_class_sets_note', { class: className })}</p>
          <div className="sp-grid">
            {guide.classSets.map(s => <SetCard key={s.id} set={s} />)}
          </div>
        </section>
      )}

      <section id="spells" className="rd-section">
        <SectionHead>{t('class_guide_spells_title', { class: className })}</SectionHead>
        <p className="rd-lead">
          {variantLevels.length > 0
            ? t('class_guide_pairs_note', { pairs: guide.pairs.length, first: Math.min(...variantLevels), last: Math.max(...variantLevels) })
            : t('class_guide_spells_note')}
        </p>
        {guide.pairs.length > 0 && (
          <ol className="cg-pairs">
            {guide.pairs.map(([base, variant]) => (
              <li key={base.id}>
                <SpellCard sp={base} />
                <SpellCard sp={variant} variant />
              </li>
            ))}
          </ol>
        )}
        {guide.single.length > 0 && (
          <div className="rd-spells">
            {guide.single.map(sp => <SpellCard key={sp.id} sp={sp} />)}
          </div>
        )}
        <p className="rd-formula-note">{t('class_guide_spells_note')}</p>
      </section>

      {guide.patch && <PatchSection patch={guide.patch} className={className} />}

      {guide.notes && (
        <section id="notes" className="rd-section">
          <SectionHead>{t('class_guide_notes_title', { class: className })}</SectionHead>
          <p className="rd-byline">
            {t('guide_by')} {guide.notes.authorUrl
              ? <a href={guide.notes.authorUrl} rel="noopener">{guide.notes.author}</a>
              : guide.notes.author}
            <span aria-hidden="true"> · </span>
            {t('class_guide_notes_patch', { patch: guide.notes.patch })}
            <span aria-hidden="true"> · </span>
            <time dateTime={guide.notes.updated}>{t('guide_updated', { date: date(guide.notes.updated) })}</time>
          </p>
          {guide.notes.sections.map(s => (
            <div key={s.title} className="cg-notes">
              <h3 className="rd-sub">{s.title}</h3>
              {s.body.map((p, i) => <p key={i}>{p}</p>)}
            </div>
          ))}
        </section>
      )}

      <section id="community-builds" className="rd-section">
        <SectionHead>{t('class_guide_builds_title', { class: className })}</SectionHead>
        {builds.length > 0 ? (
          <ul className="rd-builds">
            {builds.map(b => (
              <li key={b.id}>
                <Link to={`/${prefix}build/${b.id}`}>
                  <img src={b.gender === 'female' ? classInfo.imageFUrl : classInfo.imageUrl} alt="" width={42} height={42} loading="lazy" decoding="async" />
                  <span>
                    <b>{b.name}</b>
                    <small>
                      <span>{t('sets_card_level', { level: b.level })}</span>
                      {b.author && <span><User size={12} aria-hidden="true" />{b.author}</span>}
                      {b.rating > 0 && <span className="is-rating"><Star size={12} aria-hidden="true" />{b.rating.toLocaleString(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span>}
                      {b.likes > 0 && <span><Heart size={12} aria-hidden="true" />{b.likes}</span>}
                      {b.elements.map(el => <span key={el} className="rd-element" data-element={el}>{t(ELEMENT_STAT_KEY[el])}</span>)}
                    </small>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rd-muted">
            {t('class_guide_builds_empty', { class: className })}{' '}
            <Link className="rd-link" to={plannerPath}>{t('class_guide_cta', { class: className })}</Link>
          </p>
        )}
        <Link className="rd-link" to={`/${prefix}explore`}>{t('class_guide_builds_more')}</Link>
      </section>

      {faq.length > 0 && (
        <section id="faq" className="rd-section">
          <SectionHead>{t('class_guide_faq_title', { class: className })}</SectionHead>
          <div className="rd-faq">
            {faq.map(f => (
              <details key={f.q}>
                <summary>
                  {f.q}
                  <ChevronDown size={16} aria-hidden="true" />
                </summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
          <JsonLd data={{
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
          }} />
        </section>
      )}

      <Actions>
        <GoLink to={plannerPath} primary>
          <Hammer size={17} aria-hidden="true" />
          {t('class_guide_cta', { class: className })}
          <ArrowRight size={16} aria-hidden="true" />
        </GoLink>
      </Actions>
    </Reading>
  )
}

const DAMAGE_ORDER: DamageElement[] = ['earth', 'fire', 'water', 'air', 'neutral']

type Patch = NonNullable<Guide['patch']>
type PatchValue = Patch['changed'][number]['fields'][number]['before']

/** The class's spells that changed since the previous patch, each field before and after. */
function PatchSection({ patch, className }: { patch: Patch; className: string }) {
  const { t } = useTranslation()
  const show = (field: string, v: PatchValue): string => {
    if (Array.isArray(v)) {
      if (field === 'range') return `${v[0]}–${v[1]}`
      return (v as { kind: string; element: string; min: number; max: number }[])
        .map(h => `${t(`elem_${h.element}`)} ${h.min === h.max ? h.min : `${h.min}–${h.max}`}${h.kind === 'steal' ? ` (${t('class_guide_patch_steal')})` : ''}`)
        .join(', ')
    }
    if (field === 'crit') return `${v}%`
    if (field === 'perTurn' && v === 0) return '∞'
    return String(v)
  }
  const unchanged = !patch.isNew && patch.changed.length === 0 && patch.added.length === 0 && patch.removed === 0
  return (
    <section id="patch" className="rd-section">
      <SectionHead>{t('class_guide_patch_title', { class: className, patch: patch.patch })}</SectionHead>
      {patch.isNew && <p className="rd-lead">{t('class_guide_patch_new', { class: className, patch: patch.patch })}</p>}
      {unchanged && <p className="rd-lead">{t('class_guide_patch_none', { class: className, from: patch.from, to: patch.to })}</p>}
      {patch.changed.length > 0 && (
        <>
          <p className="rd-lead">{t('class_guide_patch_lead', { from: patch.from, to: patch.to })}</p>
          <TableScroll label={t('class_guide_patch_title', { class: className, patch: patch.patch })}>
            <table className="rd-table cg-patch">
              <thead>
                <tr>
                  <th scope="col">{t('class_guide_patch_spell')}</th>
                  <th scope="col">{t('class_guide_patch_change')}</th>
                  <th scope="col">{t('class_guide_patch_before', { version: patch.from })}</th>
                  <th scope="col">{t('class_guide_patch_after', { version: patch.to })}</th>
                </tr>
              </thead>
              <tbody>
                {patch.changed.flatMap(sp => sp.fields.map((f, i) => (
                  <tr key={`${sp.id}-${f.field}`}>
                    {i === 0 && <th scope="row" rowSpan={sp.fields.length}>{sp.name}</th>}
                    <td>{t(`class_guide_patch_field_${f.field}`)}</td>
                    <td>{show(f.field, f.before)}</td>
                    <td><b>{show(f.field, f.after)}</b></td>
                  </tr>
                )))}
              </tbody>
            </table>
          </TableScroll>
        </>
      )}
      {patch.added.length > 0 && <p>{t('class_guide_patch_added', { list: patch.added.join(', ') })}</p>}
      {patch.removed > 0 && <p>{t('class_guide_patch_removed', { total: patch.removed })}</p>}
    </section>
  )
}

type Gear = NonNullable<Guide['gear']>

/**
 * The Forger's build for each element the class plays, at every guide level
 * and in PvP: one element at a time, every one of them in the HTML.
 */
function GearSection({ gear, className, own, homePath, date }: {
  gear: Gear; className: string; own: GuideElement | null; homePath: string; date: (iso: string) => string
}) {
  const { t, i18n } = useTranslation()
  const elements = [...gear.elements].sort((a, b) => Number(b.element === own) - Number(a.element === own))
  const [active, setActive] = useState(elements[0].element)
  return (
    <section id="gear" className="rd-section">
      <SectionHead>{t('class_guide_gear_title', { class: className })}</SectionHead>
      <p className="rd-lead">{t('class_guide_gear_note', { date: date(gear.generated), version: gear.gameVersion })}</p>
      <div className="site-segmented cg-gear-pick" role="radiogroup" aria-label={t('class_guide_gear_pick')}>
        {elements.map(({ element }) => (
          <button key={element} type="button" role="radio" aria-checked={element === active} onClick={() => setActive(element)}>
            <img src={statIconUrl(ELEMENT_ICON[element])} alt="" width={16} height={16} loading="lazy" decoding="async" />
            {t(ELEMENT_STAT_KEY[element])}
          </button>
        ))}
      </div>
      {elements.map(({ element, builds }) => (
        <ol key={element} className="cg-gear" data-element={element} hidden={element !== active}>
          {builds.map(b => (
            <li key={b.id}>
              <article aria-label={b.pvp ? t('class_guide_gear_pvp', { level: b.level }) : t('class_guide_gear_level', { level: b.level })}>
                <header>
                  <h3>
                    {b.pvp ? t('class_guide_gear_pvp', { level: b.level }) : t('class_guide_gear_level', { level: b.level })}
                    <span className="cg-gear-stat-name"> · {t(ELEMENT_STAT_KEY[element])}</span>
                  </h3>
                  <ul className="cg-gear-stats">
                    {b.stats.map(st => (
                      <li key={st.key} title={t(st.label)}>
                        <img src={statIconUrl(st.icon)} alt="" width={15} height={15} loading="lazy" decoding="async" />
                        <b>{st.value}</b>
                        <span className="sr-only">{t(st.label)}</span>
                      </li>
                    ))}
                  </ul>
                  {b.met < b.total && <p className="cg-gear-met">{t('class_guide_gear_met', { met: b.met, total: b.total })}</p>}
                </header>
                <ul className="cg-gear-items">
                  {b.pieces.map(p => (
                    <li key={p.slot}>
                      {p.image && <img src={p.image} alt="" width={32} height={32} loading="lazy" decoding="async" />}
                      <span>
                        {p.name}
                        <small>
                          {t('class_guide_gear_item_level', { level: p.level })}
                          {p.exo && <> · {t('class_guide_gear_exo', { stat: t(`stat_${p.exo}`) })}</>}
                          {p.dracorune && <> · {t('class_guide_gear_dracorune')}</>}
                        </small>
                      </span>
                    </li>
                  ))}
                </ul>
                <footer>
                  {b.sets.length > 0 && (
                    <p>
                      {t('class_guide_gear_sets')}{' '}
                      {b.sets.map((s, i) => (
                        <span key={s.name}>
                          {i > 0 && ', '}
                          {s.slug ? <Link to={setPath(i18n.language, s.slug)}>{s.name}</Link> : s.name} ({s.pieces})
                        </span>
                      ))}
                    </p>
                  )}
                  <Link className="cg-gear-open" to={`${homePath}?b=${b.code}`}>
                    <Hammer size={15} aria-hidden="true" />
                    {t('class_guide_gear_open')}
                  </Link>
                </footer>
              </article>
            </li>
          ))}
        </ol>
      ))}
    </section>
  )
}

type T = ReturnType<typeof useTranslation>['t']

/** Questions answered from the guide's own data; one is left out when its data is missing. */
function faqItems({ t, guide, className, own, and, elName, buildElements, counted }: {
  t: T; guide: Guide; className: string; own: GuideElement | null
  and: (items: string[]) => string; elName: (el: string) => string
  buildElements: Map<string, number>
  counted: (counts: Partial<Record<string, number>>, key: (el: string) => string) => string
}): { q: string; a: string }[] {
  const out: { q: string; a: string }[] = []
  const top = guide.levels.at(-1)
  if (top && top.leaders.length > 0) {
    const lead = top.leaders.length === 1
      ? t('class_guide_at_200_one', { class: className, element: elName(top.leaders[0]) })
      : t('class_guide_at_200_tie', { class: className, elements: and(top.leaders.map(elName)) })
    const builds = buildElements.size > 0 ? ` ${t('class_guide_build_elements', { list: counted(Object.fromEntries(buildElements), el => ELEMENT_STAT_KEY[el as GuideElement]) })}` : ''
    out.push({
      q: t('class_guide_faq_element_q', { class: className, patch: DOFUS_PATCH }),
      a: `${t('class_guide_spell_elements_short', { class: className, list: counted(guide.elementCounts, el => `elem_${el}`) })} ${lead}${builds}`,
    })
  }
  const early = guide.levels.filter(r => r.level < 200 && r.leaders.length > 0)
  if (early.length > 0) {
    out.push({
      q: t('class_guide_faq_leveling_q', { class: className }),
      a: `${early.map(r => t('class_guide_faq_level_item', { level: r.level, elements: and(r.leaders.map(elName)) })).join('; ')}. ${t('class_guide_faq_leveling_tail')}`,
    })
  }
  if (guide.official) {
    const featured = guide.official.roles.slice(0, 3).map(r => `${r.name} (${r.value})`)
    out.push({
      q: t('class_guide_faq_role_q', { class: className }),
      a: t('class_guide_faq_role_a', { class: className, title: guide.official.title, roles: and(featured) }),
    })
    out.push({
      q: t('class_guide_faq_difficulty_q', { class: className }),
      a: t('class_guide_faq_difficulty_a', { class: className, n: guide.official.complexity }),
    })
  }
  const variants = guide.pairs.map(([, v]) => v.unlock).filter((n): n is number => n != null)
  if (variants.length > 0) {
    out.push({
      q: t('class_guide_faq_variants_q', { class: className }),
      a: t('class_guide_faq_variants_a', { class: className, pairs: guide.pairs.length, first: Math.min(...variants), last: Math.max(...variants) }),
    })
  }
  const gearElement = guide.gear?.elements.find(e => e.element === own) ?? guide.gear?.elements[0]
  const gear200 = gearElement?.builds.find(b => b.level === 200 && !b.pvp)
  if (gearElement && gear200) {
    const value = (key: string) => gear200.stats.find(st => st.key === key)?.value ?? 0
    const stat = t(ELEMENT_STAT_KEY[gearElement.element])
    out.push({
      q: t('class_guide_faq_gear_q', { class: className, patch: DOFUS_PATCH }),
      a: t('class_guide_faq_gear_a', {
        stat, ap: value('ap'), mp: value('mp'), hp: value('maxHp'),
        main: value(ELEMENT_ICON[gearElement.element]),
        items: and(gear200.pieces.filter(p => !p.slot.startsWith('dofus') && p.slot !== 'companion').map(p => p.name)),
      }),
    })
  }
  if (guide.patch) {
    const p = guide.patch
    out.push({
      q: t('class_guide_faq_patch_q', { class: className, patch: p.patch }),
      a: p.isNew
        ? t('class_guide_patch_new', { class: className, patch: p.patch })
        : p.changed.length > 0
          ? t('class_guide_faq_patch_changed', { total: p.changed.length, from: p.from, to: p.to, list: and(p.changed.map(c => c.name)) })
          : t('class_guide_patch_none', { class: className, from: p.from, to: p.to }),
    })
  }
  const element = own ?? GUIDE_ELEMENTS[0]
  const bracket = guide.byElement[element]?.find(b => b.min <= 100 && b.max >= 100)
  if (bracket && bracket.sets.length > 0) {
    out.push({
      q: t('class_guide_faq_set_q', { class: className, level: 100 }),
      a: t('class_guide_faq_set_a', { element: t(ELEMENT_STAT_KEY[element]), sets: and(bracket.sets.map(s => s.name)) }),
    })
  }
  return out
}

/** Game text with its <b>…</b> kept as bold and blank lines as paragraphs; every other tag was already dropped. */
function RichText({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n{2,}/).map((para, i) => (
        <p key={i}>
          {para.split(/(<b>.*?<\/b>)/g).map((part, j): ReactNode => (
            part.startsWith('<b>') ? <b key={j}>{part.slice(3, -4)}</b> : part
          ))}
        </p>
      ))}
    </>
  )
}

function countBy(values: string[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
  return counts
}

/** The class's French and English names when they differ from the one shown, e.g. "Iop" on the Spanish Yopuka page. */
function alsoKnownAs(classId: string, shown: string): string {
  const names = (CLASS_NAMES as Record<string, Record<string, string>>)[classId] ?? {}
  const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const seen = new Set([fold(shown)])
  const out: string[] = []
  for (const name of [names.fr, names.en]) {
    if (!name || seen.has(fold(name))) continue
    seen.add(fold(name))
    out.push(name)
  }
  return out.join(' / ')
}

function ClassSwitchLink({ id, image, current, prefix }: { id: string; image: string; current: boolean; prefix: string }) {
  const name = useClassName(id)
  return (
    <Link to={`/${prefix}classes/${id}`} aria-current={current ? 'page' : undefined} aria-label={name} title={name}>
      <img src={image} alt="" width={44} height={44} loading="lazy" decoding="async" />
    </Link>
  )
}

const KIND_KEY: Record<string, string> = {
  push: 'class_guide_kind_push', ap: 'class_guide_kind_ap', mp: 'class_guide_kind_mp',
  ap_gain: 'class_guide_kind_ap_gain', mp_gain: 'class_guide_kind_mp_gain',
  erosion: 'class_guide_kind_erosion', heal_mod: 'class_guide_kind_heal_mod',
}

function SpellCard({ sp, variant = false }: { sp: SpellSummary; variant?: boolean }) {
  const { t } = useTranslation()
  const damage = Object.entries(sp.damage) as [DamageElement, number][]
  return (
    <article style={{ '--rd-spell': damage[0] ? ELEM_COLOR[damage[0][0]] : 'var(--line)' } as CSSProperties}>
      <div className="rd-spell-head">
        {sp.image ? <img src={sp.image} alt="" width={44} height={44} loading="lazy" decoding="async" /> : <Sword size={28} aria-hidden="true" />}
        <span>
          <h3>{sp.name}</h3>
          <small>
            {sp.unlock != null ? t('class_guide_unlock', { level: sp.unlock }) : t('class_guide_grade_label', { grade: sp.grade })}
            {variant && <> · {t('class_guide_variant')}</>}
          </small>
        </span>
      </div>
      <ul>
        <li><img src={statIconUrl('ap')} alt="" width={15} height={15} loading="lazy" decoding="async" /><b>{sp.ap}</b> {t('class_guide_ap')}</li>
        <li><img src={statIconUrl('range')} alt="" width={15} height={15} loading="lazy" decoding="async" /><b>{fmtRange(sp.minRange, sp.maxRange)}</b> {t('weapon_range_label')}</li>
        {sp.maxPerTurn > 0 && <li><b>{sp.maxPerTurn}</b> {t('class_guide_per_turn')}</li>}
        {damage.map(([el, v]) => (
          <li key={el}>
            <i style={{ background: ELEM_COLOR[el] }} aria-hidden="true" />
            <b>{v}</b> {t('class_guide_damage_label')} {t(`elem_${el}`)}
          </li>
        ))}
        {sp.perAp > 0 && <li><b>{sp.perAp}</b> {t('class_guide_damage_per_ap')}</li>}
      </ul>
      {sp.kinds.length > 0 && <p className="cg-kinds">{sp.kinds.map(k => t(KIND_KEY[k])).join(' · ')}</p>}
      {sp.description && <p>{sp.description}</p>}
    </article>
  )
}

export default ClassGuidePage
