import { useTranslation } from 'react-i18next'
import { useLoaderData, type LoaderFunctionArgs } from 'react-router'
import { ChevronDown, Flame, Gauge, Gem, Hammer, HelpCircle, Scale, Sparkles, Wand2, type LucideIcon } from 'lucide-react'
import { langFromPath, langPathPrefix, langPathRootSegment } from '@/i18n/langPath.ts'
import { loadDracorunes } from '@/data/dracorunes.server.ts'
import { usePageSeo, type SeoLang } from '@/seo/useSeoMeta.ts'
import { JsonLd } from '@/seo/JsonLd.tsx'
import { DOFUS_PATCH } from '@/data/gameVersion.ts'
import { Actions, GoLink, Reading, SectionHead } from '@/features/reading/Reading.tsx'
import { GuideByline, GuideCrumbs } from '@/features/reading/GuideMeta.tsx'
import { TableScroll } from '@/features/reading/TableScroll.tsx'
import { RUNE_SECTIONS, RUNE_WEIGHT, EXOTIC_LIMIT, pointsInLimit } from '@/features/equipment/runeRules.ts'
import { RANK_WEIGHT_LIMIT, TRANSCENDENCE } from '@/features/equipment/transcendence.ts'
import { STAT_META, runeIconUrl, transcendenceIconUrl } from '@/features/equipment/statDisplay.ts'
import '@/features/reading/table.css'
import './rune-weights.css'

const SECTIONS: { id: string; Icon: LucideIcon }[] = [
  { id: 'weights',       Icon: Scale },
  { id: 'limit',         Icon: Gauge },
  { id: 'exo',           Icon: Sparkles },
  { id: 'transcendence', Icon: Gem },
  { id: 'dracorunes',    Icon: Flame },
  { id: 'faq',           Icon: HelpCircle },
]
const EXOS = ['AP', 'MP', 'Range', 'Summons'] as const
const LIMIT_CARDS = [1, 2, 3]
const FAQ = [1, 2, 3, 4, 5, 6, 7]

// Build time: the Dracorunes' official names and icons go into the HTML;
// client navigations read the generated .data file.
export async function loader({ request }: LoaderFunctionArgs) {
  return { dracorunes: await loadDracorunes(langFromPath(new URL(request.url).pathname)) }
}

export function RuneWeightsPage() {
  const { t, i18n } = useTranslation()
  const { dracorunes } = useLoaderData<typeof loader>() ?? { dracorunes: [] }
  const lang = i18n.language.slice(0, 2) as SeoLang
  const prefix = langPathPrefix(i18n.language)
  const homePath = `/${langPathRootSegment(i18n.language)}`
  const num = new Intl.NumberFormat(i18n.language).format
  const label = (stat: string) => (STAT_META[stat] ? t(STAT_META[stat].tKey) : stat)
  const vars = {
    patch: DOFUS_PATCH, limit: EXOTIC_LIMIT,
    ap: RUNE_WEIGHT.AP, mp: RUNE_WEIGHT.MP, range: RUNE_WEIGHT.Range, summons: RUNE_WEIGHT.Summons,
    rank1: RANK_WEIGHT_LIMIT[0], rank2: RANK_WEIGHT_LIMIT[1], rank3: RANK_WEIGHT_LIMIT[2],
  }
  usePageSeo(lang, 'runes', {
    title: t('runesguide_seo_title', vars),
    description: t('runesguide_seo_description', vars),
  })
  const title = t('runesguide_title', vars)
  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map(n => ({
      '@type': 'Question',
      name: t(`runesguide_faq_${n}_q`, vars),
      acceptedAnswer: { '@type': 'Answer', text: t(`runesguide_faq_${n}_a`, vars) },
    })),
  }

  return (
    <Reading
      className="rd-forge"
      before={<GuideCrumbs slug="runes" />}
      kicker={t('forgeguide_kicker')}
      title={title}
      intro={
        <>
          <p>{t('runesguide_intro', vars)}</p>
          <GuideByline slug="runes" headline={title} description={t('runesguide_seo_description', vars)} />
          <Actions>
            <GoLink to={homePath} primary><Hammer size={17} aria-hidden="true" />{t('runesguide_cta_open')}</GoLink>
            <GoLink to={`/${prefix}forge-guide`}><Wand2 size={17} aria-hidden="true" />{t('nav_forge_guide')}</GoLink>
          </Actions>
        </>
      }
      tocLabel={t('forgeguide_toc')}
      toc={SECTIONS.map(s => ({ id: s.id, label: t(`runesguide_${s.id}_title`), Icon: s.Icon }))}
    >
      <section id="weights" className="rd-section">
        <SectionHead Icon={Scale}>{t('runesguide_weights_title')}</SectionHead>
        <p className="rd-lead">{t('runesguide_weights_intro', vars)}</p>
        {RUNE_SECTIONS.map(group => (
          <div key={group.labelKey} className="rd-table-group">
            <h3 className="rd-sub">{t(group.labelKey)}</h3>
            <TableScroll label={t(group.labelKey)}>
              <table className="rd-table">
                <thead>
                  <tr>
                    <th scope="col">{t('runesguide_col_rune')}</th>
                    <th scope="col">{t('runesguide_col_weight')}</th>
                    <th scope="col">{t('runesguide_col_fit', vars)}</th>
                  </tr>
                </thead>
                <tbody>
                  {group.stats.map(stat => (
                    <tr key={stat}>
                      <th scope="row">
                        <img src={runeIconUrl(stat) ?? ''} alt="" width={28} height={28} loading="lazy" />
                        {label(stat)}
                      </th>
                      <td>{num(RUNE_WEIGHT[stat])}</td>
                      <td>{num(pointsInLimit(stat))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          </div>
        ))}
      </section>

      <section id="limit" className="rd-section">
        <SectionHead Icon={Gauge}>{t('runesguide_limit_title', vars)}</SectionHead>
        <p className="rd-lead">{t('runesguide_limit_intro', vars)}</p>
        <ol className="rd-cards is-grid">
          {LIMIT_CARDS.map(n => (
            <li key={n}>
              <h3>{t(`runesguide_limit_${n}_title`)}</h3>
              <p>{t(`runesguide_limit_${n}_body`, vars)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="exo" className="rd-section">
        <SectionHead Icon={Sparkles}>{t('runesguide_exo_title')}</SectionHead>
        <p className="rd-lead">{t('runesguide_exo_intro', vars)}</p>
        <TableScroll label={t('runesguide_exo_title')}>
          <table className="rd-table">
            <thead>
              <tr>
                <th scope="col">{t('runesguide_col_exo')}</th>
                <th scope="col">{t('runesguide_col_weight')}</th>
                <th scope="col">{t('runesguide_col_left', vars)}</th>
              </tr>
            </thead>
            <tbody>
              {EXOS.map(stat => (
                <tr key={stat}>
                  <th scope="row">
                    <img src={runeIconUrl(stat) ?? ''} alt="" width={28} height={28} loading="lazy" />
                    {label(stat)}
                  </th>
                  <td>{num(RUNE_WEIGHT[stat])}</td>
                  <td>{num(EXOTIC_LIMIT - RUNE_WEIGHT[stat])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className="rd-example"><b>{t('forgeguide_example')}</b>{t('runesguide_exo_example', vars)}</p>
      </section>

      <section id="transcendence" className="rd-section">
        <SectionHead Icon={Gem}>{t('runesguide_transcendence_title')}</SectionHead>
        <p className="rd-lead">{t('runesguide_transcendence_intro', vars)}</p>
        <TableScroll label={t('runesguide_transcendence_title')}>
          <table className="rd-table">
            <thead>
              <tr>
                <th scope="col">{t('runesguide_col_rune')}</th>
                {[1, 2, 3].map(rank => (
                  <th key={rank} scope="col">
                    {t('rune_rank', { rank })}
                    <small>{t('runesguide_col_rank_limit', { limit: RANK_WEIGHT_LIMIT[rank - 1] })}</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TRANSCENDENCE.map(row => (
                <tr key={row.stat}>
                  <th scope="row">
                    <img src={transcendenceIconUrl(row.stat) ?? ''} alt="" width={28} height={28} loading="lazy" />
                    {label(row.stat)}
                  </th>
                  {row.ranks.map((value, i) => (
                    <td key={i}>{value > 0 ? `+${num(value)}` : <span aria-label={t('runesguide_no_rank')}>—</span>}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </section>

      <section id="dracorunes" className="rd-section">
        <SectionHead Icon={Flame}>{t('runesguide_dracorunes_title', vars)}</SectionHead>
        <p className="rd-lead">{t('runesguide_dracorunes_intro')}</p>
        <ul className="rd-cards is-grid rd-dracorunes">
          {dracorunes.map(d => (
            <li key={d.kind}>
              {d.image && <img src={d.image} alt="" width={48} height={48} loading="lazy" />}
              <h3>{d.name}</h3>
              <p>
                {d.kind === 'ivory' || d.kind === 'ebony'
                  ? t(`runesguide_dracorunes_${d.kind}`)
                  : t('runesguide_dracorunes_element', { element: t(`elem_${d.kind}`) })}
              </p>
            </li>
          ))}
        </ul>
        <p className="rd-example"><b>{t('forgeguide_example')}</b>{t('runesguide_dracorunes_rules')}</p>
      </section>

      <section id="faq" className="rd-section">
        <SectionHead Icon={HelpCircle}>{t('runesguide_faq_title')}</SectionHead>
        <div className="rd-faq">
          {FAQ.map(n => (
            <details key={n}>
              <summary>
                {t(`runesguide_faq_${n}_q`, vars)}
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <p>{t(`runesguide_faq_${n}_a`, vars)}</p>
            </details>
          ))}
        </div>
        <JsonLd data={faqLd} />
      </section>

      <Actions>
        <GoLink to={homePath} primary><Hammer size={17} aria-hidden="true" />{t('runesguide_cta_open')}</GoLink>
      </Actions>
    </Reading>
  )
}

export default RuneWeightsPage
