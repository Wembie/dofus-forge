import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { langPathPrefix } from '@/i18n/langPath.ts'
import { CLASS_DATA } from '@/features/class-picker/classData.ts'
import { resolveClassName } from '@/features/class-picker/useClassName.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { JsonLd } from '@/seo/JsonLd.tsx'
import './homeGuide.css'

const FEATURES = ['catalog', 'sets', 'runes', 'optimizer', 'share', 'explore'] as const
const FAQ_NUMS = [1, 2, 3, 4, 5] as const

/** Plain reading copy under the workshop: what the site is, what it does,
 * links to every class guide, the sets and the guides, and the FAQ. It is the
 * home's indexable text; the workshop above it is mostly controls. */
export function HomeGuide() {
  const { t, i18n } = useTranslation()
  const prefix = langPathPrefix(i18n.language)
  const lang = i18n.language.slice(0, 2)
  const classNames = useDataStore(s => s.classNames)
  const guides: [string, string][] = [
    ['sets', 'nav_sets'],
    ['forge-guide', 'nav_forge_guide'],
    ['damage-guide', 'nav_damage_guide'],
    ['how-to-use', 'nav_how_to_use'],
    ['explore', 'explore_open'],
    ['about', 'nav_about'],
  ]

  return (
    <div className="home-guide">
      <section aria-labelledby="home-about">
        <h2 id="home-about">{t('seo_about_title')}</h2>
        <p className="home-guide-lead">{t('seo_about_body')}</p>
      </section>

      <section aria-labelledby="home-features">
        <h2 id="home-features">{t('seo_features_title')}</h2>
        <div className="home-guide-features">
          {FEATURES.map(key => (
            <div key={key}>
              <h3>{t(`seo_feature_${key}_title`)}</h3>
              <p>{t(`seo_feature_${key}_desc`)}</p>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="home-classes">
        <h2 id="home-classes">{t('home_classes_title')}</h2>
        <p className="home-guide-lead">{t('seo_classes_body')}</p>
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
              <dt>{t(`seo_faq_q${n}`)}</dt>
              <dd>{t(`seo_faq_a${n}`)}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* The FAQ is also on /about; Google wants one marked-up copy, so it is this one. */}
      <JsonLd data={{
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: FAQ_NUMS.map(n => ({
          '@type': 'Question',
          name: t(`seo_faq_q${n}`),
          acceptedAnswer: { '@type': 'Answer', text: t(`seo_faq_a${n}`) },
        })),
      }} />
    </div>
  )
}
