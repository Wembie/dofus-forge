import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { langPathPrefix } from '@/i18n/langPath.ts'
import { CLASS_DATA } from '@/features/class-picker/classData.ts'
import { resolveClassName } from '@/features/class-picker/useClassName.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { DOFUS_GAME_VERSION } from '@/data/gameVersion.ts'
import { JsonLd } from '@/seo/JsonLd.tsx'
import './homeGuide.css'

const STEPS = [1, 2, 3, 4] as const
const FEATURES = ['catalog', 'sets', 'runes', 'draco', 'forger', 'pvp', 'compare', 'share'] as const
const FAQ_NUMS = [1, 2, 3, 4, 5, 6, 7] as const

/** The home's reading copy, folded under one line at the end of the workshop.
 * It is in the prerendered HTML and opens with a click, so search engines
 * index it as regular page content while the workshop stays uncluttered. */
export function HomeGuide() {
  const { t, i18n } = useTranslation()
  const prefix = langPathPrefix(i18n.language)
  const lang = i18n.language.slice(0, 2)
  const classNames = useDataStore(s => s.classNames)
  const version = { version: DOFUS_GAME_VERSION }
  const guides: [string, string][] = [
    ['sets', 'nav_sets'],
    ['forge-guide', 'nav_forge_guide'],
    ['damage-guide', 'nav_damage_guide'],
    ['runes', 'nav_runes'],
    ['almanax', 'almanax_nav'],
    ['how-to-use', 'nav_how_to_use'],
    ['explore', 'explore_open'],
    ['about', 'nav_about'],
  ]

  return (
    <details className="home-guide">
      <summary>{t('home_seo_summary')}</summary>

      <section aria-labelledby="home-about">
        <h2 id="home-about">{t('home_seo_intro_title')}</h2>
        <p className="home-guide-lead">{t('home_seo_intro', version)}</p>
      </section>

      <section aria-labelledby="home-steps">
        <h2 id="home-steps">{t('home_seo_steps_title')}</h2>
        <ol className="home-guide-steps">
          {STEPS.map(n => <li key={n}>{t(`home_seo_step${n}`)}</li>)}
        </ol>
      </section>

      <section aria-labelledby="home-features">
        <h2 id="home-features">{t('home_seo_features_title')}</h2>
        <div className="home-guide-features">
          {FEATURES.map(key => (
            <div key={key}>
              <h3>{t(`home_seo_feature_${key}_title`)}</h3>
              <p>{t(`home_seo_feature_${key}_desc`)}</p>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="home-classes">
        <h2 id="home-classes">{t('home_classes_title')}</h2>
        <p className="home-guide-lead">{t('home_seo_classes_body')}</p>
        <ul className="home-guide-classes">
          {CLASS_DATA.map(c => (
            <li key={c.id}>
              <Link to={`/${prefix}classes/${c.id}`}>
                <img src={c.imageUrl} alt="" width={28} height={28} loading="lazy" decoding="async" />
                {resolveClassName(c.id, lang, classNames)}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="home-guides">
        <h2 id="home-guides">{t('home_guides_title')}</h2>
        <ul className="home-guide-links">
          {guides.map(([path, label]) => (
            <li key={path}><Link to={`/${prefix}${path}`}>{t(label)}</Link></li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="home-faq">
        <h2 id="home-faq">{t('seo_faq_title')}</h2>
        <dl className="home-guide-faq">
          {FAQ_NUMS.map(n => (
            <div key={n}>
              <dt>{t(`home_seo_faq_q${n}`)}</dt>
              <dd>{t(`home_seo_faq_a${n}`, version)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <JsonLd data={{
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: FAQ_NUMS.map(n => ({
          '@type': 'Question',
          name: t(`home_seo_faq_q${n}`),
          acceptedAnswer: { '@type': 'Answer', text: t(`home_seo_faq_a${n}`, version) },
        })),
      }} />
    </details>
  )
}
