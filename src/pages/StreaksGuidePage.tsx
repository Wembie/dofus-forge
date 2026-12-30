import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { LinksFunction } from 'react-router'
import { CalendarCheck, ChevronDown, Flame, FolderOpen, Gift, HelpCircle, ShieldCheck, Sparkles, UserRound, type LucideIcon } from 'lucide-react'
import { langPathPrefix } from '@/i18n/langPath.ts'
import { usePageSeo, type SeoLang } from '@/seo/useSeoMeta.ts'
import { JsonLd } from '@/seo/JsonLd.tsx'
import { Actions, GoLink, Reading, SectionHead } from '@/features/reading/Reading.tsx'
import { GuideByline, GuideCrumbs } from '@/features/reading/GuideMeta.tsx'
import { TableScroll } from '@/features/reading/TableScroll.tsx'
import { BASE_BUILD_LIMIT, STREAK_DAYS_PER_BUILD_SLOT, buildLimitWithStreak, streakBuildBonus } from '@/features/profile/streakRules.ts'
import { formatStreakDayChange } from '@/features/profile/streakDay.ts'
import { EXCLUSIVE_CHAPTERS, EXCLUSIVE_REWARDS } from '@/features/profile/exclusiveRewards.ts'
import { COSMETIC_FRAMES } from '@/features/cosmetics/frames.ts'
import '@/features/reading/table.css'
import './streaks-guide.css'

const SECTIONS: { id: string; Icon: LucideIcon }[] = [
  { id: 'earn',    Icon: CalendarCheck },
  { id: 'lose',    Icon: Flame },
  { id: 'slots',   Icon: FolderOpen },
  { id: 'frames',  Icon: UserRound },
  { id: 'rewards', Icon: Sparkles },
  { id: 'keep',    Icon: ShieldCheck },
  { id: 'faq',     Icon: HelpCircle },
]
const EARN_CARDS = [1, 2, 3, 4]
const FAQ = [1, 2, 3, 4, 5, 6, 7]
const SLOT_EXAMPLE_DAYS = [1, 5, 7, 10, 14, 30, 60, 100, 365]
const FORMULA_EXAMPLE_DAYS = 37
const KEEP_ROWS = [
  ['record', 'kept'],
  ['frames', 'kept'],
  ['rewards', 'kept'],
  ['builds', 'builds_after'],
  ['slots', 'slots_after'],
] as const
const REWARDS = [...EXCLUSIVE_REWARDS].sort((a, b) => a.threshold - b.threshold)
const DAY_CHANGE_SAMPLE = '00:00 GMT+00'
const chapterName = new Map<string, string>(EXCLUSIVE_CHAPTERS.map(c => [c.id, c.nameKey]))

// The page's h1 is set in Alegreya: start the font with the HTML instead of after
// layout (scoped to this route, not a site-wide preload).
export const links: LinksFunction = () => [
  { rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/alegreya/Alegreya-v04.woff2', crossOrigin: 'anonymous' },
]

export function StreaksGuidePage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language.slice(0, 2) as SeoLang
  const prefix = langPathPrefix(i18n.language)
  const num = new Intl.NumberFormat(i18n.language).format
  // Prerendered at build time: the visitor's own clock only after mount.
  const [localDayChange, setLocalDayChange] = useState<string | null>(null)
  useEffect(() => setLocalDayChange(formatStreakDayChange(Date.now(), i18n.language)), [i18n.language])

  const vars = {
    base: BASE_BUILD_LIMIT,
    every: STREAK_DAYS_PER_BUILD_SLOT,
    exampleDays: FORMULA_EXAMPLE_DAYS,
    exampleBonus: streakBuildBonus(FORMULA_EXAMPLE_DAYS),
    example: buildLimitWithStreak(FORMULA_EXAMPLE_DAYS),
    year: buildLimitWithStreak(365),
    first: REWARDS[0].threshold,
    last: REWARDS[REWARDS.length - 1].threshold,
    count: REWARDS.length,
  }
  usePageSeo(lang, 'streaks', {
    title: t('streaks_guide_seo_title', vars),
    description: t('streaks_guide_seo_description', vars),
  })
  const title = t('streaks_guide_title')
  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map(n => ({
      '@type': 'Question',
      name: t(`streaks_guide_faq_${n}_q`, vars),
      acceptedAnswer: { '@type': 'Answer', text: t(`streaks_guide_faq_${n}_a`, vars) },
    })),
  }
  const accountLink = `/${prefix}account#streak-rewards`

  return (
    <Reading
      className="rd-streaks"
      before={<GuideCrumbs slug="streaks" />}
      kicker={t('streaks_guide_kicker')}
      title={title}
      intro={
        <>
          <p>{t('streaks_guide_intro', vars)}</p>
          <GuideByline slug="streaks" headline={title} description={t('streaks_guide_seo_description', vars)} gameData={false} />
          <Actions>
            <GoLink to={accountLink} primary><Flame size={17} aria-hidden="true" />{t('streaks_guide_cta_account')}</GoLink>
          </Actions>
        </>
      }
      tocLabel={t('forgeguide_toc')}
      toc={SECTIONS.map(s => ({ id: s.id, label: t(`streaks_guide_${s.id}_title`), Icon: s.Icon }))}
    >
      <section id="earn" className="rd-section">
        <SectionHead Icon={CalendarCheck}>{t('streaks_guide_earn_title')}</SectionHead>
        <p className="rd-lead">{t('streaks_guide_earn_intro')}</p>
        <ol className="rd-cards is-grid">
          {EARN_CARDS.map(n => (
            <li key={n}>
              <h3>{t(`streaks_guide_earn_${n}_title`)}</h3>
              <p>{t(`streaks_guide_earn_${n}_body`)}</p>
              {n === 2 && (
                // Same line reserved in the prerender (hidden UTC sample) so the visitor's hour swaps in without a layout shift.
                <p className="rd-streaks-local" style={localDayChange ? undefined : { visibility: 'hidden' }} aria-hidden={localDayChange ? undefined : true}>
                  {t('streaks_guide_earn_local', { time: localDayChange ?? DAY_CHANGE_SAMPLE })}
                </p>
              )}
            </li>
          ))}
        </ol>
      </section>

      <section id="lose" className="rd-section">
        <SectionHead Icon={Flame}>{t('streaks_guide_lose_title')}</SectionHead>
        <p className="rd-lead">{t('streaks_guide_lose_intro')}</p>
        <p className="rd-example"><b>{t('forgeguide_example')}</b>{t('streaks_guide_lose_example')}</p>
        <p>{t('streaks_guide_lose_no_grace')}</p>
        <p>{t('streaks_guide_lose_record')}</p>
      </section>

      <section id="slots" className="rd-section">
        <SectionHead Icon={FolderOpen}>{t('streaks_guide_slots_title')}</SectionHead>
        <p className="rd-lead">{t('streaks_guide_slots_intro', vars)}</p>
        <TableScroll label={t('streaks_guide_slots_title')}>
          <table className="rd-table">
            <thead>
              <tr>
                <th scope="col">{t('streaks_guide_col_streak')}</th>
                <th scope="col">{t('streaks_guide_col_bonus')}</th>
                <th scope="col">{t('streaks_guide_col_total')}</th>
              </tr>
            </thead>
            <tbody>
              {SLOT_EXAMPLE_DAYS.map(days => (
                <tr key={days}>
                  <th scope="row">{t('streak_day_count', { count: days })}</th>
                  <td>+{num(streakBuildBonus(days))}</td>
                  <td>{num(buildLimitWithStreak(days))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className="rd-example"><b>{t('forgeguide_example')}</b>{t('streaks_guide_slots_formula', vars)}</p>
        <ul className="rd-streaks-notes">
          <li>{t('streaks_guide_slots_no_cap', vars)}</li>
          <li>{t('streaks_guide_slots_active')}</li>
          <li>{t('streaks_guide_slots_all_builds')}</li>
          <li>{t('streaks_guide_slots_ranks')}</li>
          <li>{t('streaks_guide_slots_break')}</li>
        </ul>
      </section>

      <section id="frames" className="rd-section">
        <SectionHead Icon={UserRound}>{t('streaks_guide_frames_title')}</SectionHead>
        <p className="rd-lead">{t('streaks_guide_frames_intro')}</p>
        <TableScroll label={t('streaks_guide_frames_title')}>
          <table className="rd-table">
            <thead>
              <tr>
                <th scope="col">{t('streaks_guide_col_frame')}</th>
                <th scope="col">{t('streaks_guide_col_record')}</th>
              </tr>
            </thead>
            <tbody>
              {COSMETIC_FRAMES.map(frame => (
                <tr key={frame.id}>
                  <th scope="row">
                    <span className="rd-streaks-named">
                      <img className="rd-streaks-frame" src={frame.assetPath} alt="" width={36} height={36} loading="lazy" />
                      <span>{t(frame.nameKey)}</span>
                    </span>
                  </th>
                  <td>{t('streak_day_count', { count: frame.threshold ?? 0 })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p>{t('streaks_guide_frames_choose')}</p>
      </section>

      <section id="rewards" className="rd-section">
        <SectionHead Icon={Sparkles}>{t('streaks_guide_rewards_title')}</SectionHead>
        <p className="rd-lead">{t('streaks_guide_rewards_intro', vars)}</p>
        <TableScroll label={t('streaks_guide_rewards_title')}>
          <table className="rd-table">
            <thead>
              <tr>
                <th scope="col">{t('streaks_guide_col_reward')}</th>
                <th scope="col">{t('streaks_guide_col_record')}</th>
                <th scope="col">{t('streaks_guide_col_chapter')}</th>
              </tr>
            </thead>
            <tbody>
              {REWARDS.map(reward => (
                <tr key={reward.slug}>
                  <th scope="row">
                    <span className="rd-streaks-named">
                      <img className="rd-streaks-portrait" src={reward.avatarPath} alt="" width={40} height={40} loading="lazy" decoding="async" />
                      <span>{t(reward.nameKey)}</span>
                    </span>
                  </th>
                  <td>{t('streak_day_count', { count: reward.threshold })}</td>
                  <td className="rd-streaks-text">{t(chapterName.get(reward.chapter) ?? '')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p>{t('streaks_guide_rewards_events')}</p>
        <Actions>
          <GoLink to={accountLink}><Sparkles size={17} aria-hidden="true" />{t('streak_view_rewards')}</GoLink>
          <GoLink to={`/${prefix}events`}><Gift size={17} aria-hidden="true" />{t('events_page_title')}</GoLink>
        </Actions>
      </section>

      <section id="keep" className="rd-section">
        <SectionHead Icon={ShieldCheck}>{t('streaks_guide_keep_title')}</SectionHead>
        <p className="rd-lead">{t('streaks_guide_keep_intro')}</p>
        <TableScroll label={t('streaks_guide_keep_title')}>
          <table className="rd-table">
            <thead>
              <tr>
                <th scope="col">{t('streaks_guide_col_what')}</th>
                <th scope="col">{t('streaks_guide_col_after')}</th>
              </tr>
            </thead>
            <tbody>
              {KEEP_ROWS.map(([row, after]) => (
                <tr key={row}>
                  <th scope="row">{t(`streaks_guide_keep_row_${row}`)}</th>
                  <td className="rd-streaks-text">{t(`streaks_guide_keep_${after}`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </section>

      <section id="faq" className="rd-section">
        <SectionHead Icon={HelpCircle}>{t('streaks_guide_faq_title')}</SectionHead>
        <div className="rd-faq">
          {FAQ.map(n => (
            <details key={n}>
              <summary>
                {t(`streaks_guide_faq_${n}_q`, vars)}
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <p>{t(`streaks_guide_faq_${n}_a`, vars)}</p>
            </details>
          ))}
        </div>
        <JsonLd data={faqLd} />
      </section>

      <Actions>
        <GoLink to={accountLink} primary><Flame size={17} aria-hidden="true" />{t('streaks_guide_cta_account')}</GoLink>
      </Actions>
    </Reading>
  )
}

export default StreaksGuidePage
