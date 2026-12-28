import { useDeferredValue, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarDays, ClipboardCopy, Copy, HelpCircle, RotateCw, Search, ShoppingBasket, X } from 'lucide-react'
import { langPathPrefix, langPathRootSegment } from '@/i18n/langPath.ts'
import { usePageSeo, type SeoLang } from '@/seo/useSeoMeta.ts'
import { Breadcrumbs, JsonLd } from '@/seo/JsonLd.tsx'
import { Reading, SectionHead } from '@/features/reading/Reading.tsx'
import { normalizeSearch } from '@/ui'
import { useToastStore } from '@/store/toastStore.ts'
import { addDays, groupByWeek, shoppingList, weekStart, type AlmanaxDay } from '@/features/almanax/almanax.ts'
import { useAlmanax, useDayFormat, useNow } from '@/features/almanax/useAlmanax.ts'
import { Countdown, OfferingIcon } from '@/features/almanax/AlmanaxParts.tsx'
import '@/features/almanax/almanax.css'

const SHOPPING_SPANS = [7, 14, 30] as const
const FAQ = [1, 2, 3, 4]

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

function TodayCard({ day, now, onCopyName }: { day: AlmanaxDay; now: number; onCopyName: (name: string) => void }) {
  const { t, i18n } = useTranslation()
  const longDay = useDayFormat({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const num = new Intl.NumberFormat(i18n.language).format
  return (
    <article className="alx-today" aria-labelledby="alx-today-title">
      <div className="alx-today-top">
        <p className="account-eyebrow" id="alx-today-title">{t('almanax_today')}</p>
        <p className="alx-today-date"><time dateTime={day.date}>{longDay(day.date)}</time></p>
        <Countdown now={now} showLocal />
      </div>
      <div className="alx-today-main">
        <OfferingIcon icon={day.item.icon} size={88} />
        <div className="alx-today-offering">
          <p className="alx-label">{t('almanax_offering_label')}</p>
          <p className="alx-today-item">
            <span className="alx-qty">{t('almanax_quantity', { count: day.quantity })}</span>
            <span>{day.item.name}</span>
          </p>
          <button type="button" className="alx-button is-quiet" onClick={() => onCopyName(day.item.name)} aria-label={t('almanax_copy_name_of', { item: day.item.name })}>
            <Copy size={15} aria-hidden="true" />{t('almanax_copy_name')}
          </button>
        </div>
      </div>
      <dl className="alx-today-facts">
        <div className="alx-today-bonus">
          <dt className="alx-label">{t('almanax_bonus_label')}</dt>
          <dd>
            <b>{day.bonus.name}</b>
            <span>{day.bonus.description}</span>
          </dd>
        </div>
        {day.kamas > 0 && (
          <div>
            <dt className="alx-label">{t('almanax_reward_label')}</dt>
            <dd className="alx-kamas">{t('almanax_kamas', { amount: num(day.kamas) })}</dd>
          </div>
        )}
      </dl>
    </article>
  )
}

function ShoppingList({ days, onCopied }: { days: AlmanaxDay[]; onCopied: (ok: boolean) => void }) {
  const { t, i18n } = useTranslation()
  const groupId = useId()
  const [span, setSpan] = useState<number>(SHOPPING_SPANS[0])
  const shortDay = useDayFormat({ day: 'numeric', month: 'short' })
  const num = new Intl.NumberFormat(i18n.language).format
  const covered = days.slice(0, span)
  const list = shoppingList(covered)
  const total = list.reduce((sum, item) => sum + item.quantity, 0)

  async function copy() {
    const first = covered[0]?.date
    const last = covered[covered.length - 1]?.date
    const heading = first && last ? t('almanax_shopping_heading', { from: shortDay(first), to: shortDay(last) }) : ''
    const lines = list.map(item => `${t('almanax_quantity', { count: item.quantity })} ${item.name}`)
    onCopied(await copyText([heading, ...lines].filter(Boolean).join('\n')))
  }

  return (
    <aside className="alx-shopping" aria-labelledby={`${groupId}-title`}>
      <div className="alx-shopping-head">
        <h2 id={`${groupId}-title`}><ShoppingBasket size={18} aria-hidden="true" />{t('almanax_shopping_title')}</h2>
        <p>{t('almanax_shopping_lead')}</p>
      </div>
      <div className="alx-segmented" role="group" aria-label={t('almanax_shopping_range')}>
        {SHOPPING_SPANS.filter(n => n === SHOPPING_SPANS[0] || n <= days.length).map(n => (
          <button key={n} type="button" aria-pressed={span === n} onClick={() => setSpan(n)}>
            {t('almanax_shopping_days', { count: n })}
          </button>
        ))}
      </div>
      <ul className="alx-shopping-list">
        {list.map(item => (
          <li key={item.id}>
            <OfferingIcon icon={item.icon} size={36} />
            <span className="alx-shopping-name">{item.name}</span>
            <span className="alx-qty">{t('almanax_quantity', { count: item.quantity })}</span>
          </li>
        ))}
      </ul>
      <div className="alx-shopping-foot">
        <p>{t('almanax_shopping_total', { items: num(total), days: covered.length })}</p>
        <button type="button" className="site-primary" onClick={copy}>
          <ClipboardCopy size={16} aria-hidden="true" />{t('almanax_copy_list')}
        </button>
      </div>
    </aside>
  )
}

function UpcomingDays({ days, today }: { days: AlmanaxDay[]; today: string }) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const [query, setQuery] = useState('')
  const [bonus, setBonus] = useState('')
  const deferredQuery = useDeferredValue(query)
  const weekday = useDayFormat({ weekday: 'short' })
  const dayNum = useDayFormat({ day: 'numeric' })
  const month = useDayFormat({ month: 'short' })
  const weekOf = useDayFormat({ day: 'numeric', month: 'long' })

  const bonusTypes = useMemo(() => {
    const types = new Map<string, string>()
    for (const d of days) if (d.bonus.type && !types.has(d.bonus.type)) types.set(d.bonus.type, d.bonus.name)
    return [...types].sort((a, b) => a[1].localeCompare(b[1], i18n.language))
  }, [days, i18n.language])

  const needle = normalizeSearch(deferredQuery.trim())
  const shown = days.filter(d =>
    (!bonus || d.bonus.type === bonus) &&
    (!needle || normalizeSearch(`${d.item.name} ${d.bonus.name} ${d.bonus.description}`).includes(needle)))
  const filtered = needle !== '' || bonus !== ''
  const thisWeek = weekStart(today)
  const tomorrow = days[1]?.date

  const nextWeek = addDays(thisWeek, 7)
  const weekLabel = (start: string) => {
    if (start === thisWeek) return t('almanax_week_this')
    if (start === nextWeek) return t('almanax_week_next')
    return t('almanax_week_of', { date: weekOf(start) })
  }

  return (
    <section id="days" className="rd-section alx-days-section" aria-labelledby={`${id}-title`}>
      <div className="rd-section-head">
        <span className="rd-section-icon"><CalendarDays size={18} aria-hidden="true" /></span>
        <h2 id={`${id}-title`}>{t('almanax_list_title')}</h2>
      </div>
      <p className="rd-lead">{t('almanax_list_lead')}</p>

      <div className="alx-filters" role="search">
        <label className="alx-search">
          <span className="sr-only">{t('almanax_search_label')}</span>
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={t('almanax_search_placeholder')}
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <label className="alx-select">
          <span className="sr-only">{t('almanax_filter_bonus')}</span>
          <select value={bonus} onChange={e => setBonus(e.target.value)}>
            <option value="">{t('almanax_filter_all')}</option>
            {bonusTypes.map(([type, name]) => <option key={type} value={type}>{name}</option>)}
          </select>
        </label>
        <p className="alx-results" aria-live="polite">{t('almanax_results', { count: shown.length, total: days.length })}</p>
      </div>

      {shown.length === 0 && (
        <div className="alx-empty">
          <p>{t('almanax_no_match')}</p>
          <button type="button" className="alx-button" onClick={() => { setQuery(''); setBonus('') }}>
            <X size={15} aria-hidden="true" />{t('almanax_clear_filters')}
          </button>
        </div>
      )}

      {groupByWeek(shown).map(week => (
        <section key={week.start} className="alx-week" aria-label={weekLabel(week.start)}>
          <h3 className="alx-week-title">{weekLabel(week.start)}</h3>
          <ol className="alx-days">
            {week.days.map(day => (
              <li key={day.date} className={day.date === today ? 'is-today' : undefined}>
                <time className="alx-day-date" dateTime={day.date}>
                  <span className="alx-day-weekday">{weekday(day.date)}</span>
                  <span className="alx-day-num">{dayNum(day.date)}</span>
                  <span className="alx-day-month">{month(day.date)}</span>
                </time>
                <OfferingIcon icon={day.item.icon} size={48} />
                <div className="alx-day-body">
                  <p className="alx-offering">
                    <span className="alx-qty">{t('almanax_quantity', { count: day.quantity })}</span>
                    <span className="alx-item-name">{day.item.name}</span>
                    {day.date === today && <span className="alx-badge is-today">{t('almanax_today_badge')}</span>}
                    {day.date === tomorrow && !filtered && <span className="alx-badge">{t('almanax_tomorrow_badge')}</span>}
                  </p>
                  <p className="alx-bonus">
                    <span className="alx-bonus-name">{day.bonus.name}</span>
                    <span className="alx-bonus-desc">{day.bonus.description}</span>
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </section>
  )
}

export function AlmanaxPage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language.slice(0, 2) as SeoLang
  const prefix = langPathPrefix(i18n.language)
  const addToast = useToastStore(s => s.addToast)
  const now = useNow(30_000)
  const state = useAlmanax(i18n.language, now)
  const title = t('almanax_title')

  usePageSeo(lang, 'almanax', {
    title: t('almanax_seo_title'),
    description: t('almanax_seo_description'),
  })

  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map(n => ({
      '@type': 'Question',
      name: t(`almanax_faq_${n}_q`),
      acceptedAnswer: { '@type': 'Answer', text: t(`almanax_faq_${n}_a`) },
    })),
  }

  const copied = (message: string) => (ok: boolean) => addToast(ok ? t(message) : t('almanax_copy_failed'), ok ? '✓' : '!')
  const onCopyName = async (name: string) => copied('almanax_copied_name')(await copyText(name))

  return (
    <Reading
      className="rd-almanax"
      before={
        <div className="rd-crumbs">
          <Breadcrumbs crumbs={[
            { label: t('app_title'), to: `/${langPathRootSegment(i18n.language)}` },
            { label: t('almanax_nav'), to: `/${prefix}almanax` },
          ]} />
        </div>
      }
      kicker={t('almanax_kicker')}
      title={title}
      intro={<p>{t('almanax_intro')}</p>}
    >
      <div className="alx-board" aria-busy={state.status === 'loading'}>
        {state.status === 'loading' && (
          <div className="alx-today alx-today-loading" role="status">
            <span className="alx-icon alx-skeleton" style={{ width: 88, height: 88 }} aria-hidden="true" />
            <div className="alx-panel-text" aria-hidden="true">
              <span className="alx-skeleton alx-skeleton-line" style={{ width: '40%' }} />
              <span className="alx-skeleton alx-skeleton-line" style={{ width: '70%' }} />
              <span className="alx-skeleton alx-skeleton-line" style={{ width: '55%' }} />
            </div>
            <span className="sr-only">{t('almanax_loading')}</span>
          </div>
        )}
        {state.status === 'error' && (
          <div className="alx-today alx-unavailable" role="alert">
            <p>{t('almanax_unavailable')}</p>
            <button type="button" className="alx-button" onClick={state.retry}>
              <RotateCw size={15} aria-hidden="true" />{t('almanax_retry')}
            </button>
          </div>
        )}
        {state.status === 'ready' && now !== null && (
          <>
            {state.stale && <p className="alx-stale" role="status">{t('almanax_stale')}</p>}
            <TodayCard day={state.days[0]} now={now} onCopyName={onCopyName} />
            <ShoppingList days={state.days} onCopied={copied('almanax_copied_list')} />
          </>
        )}
      </div>

      {state.status === 'ready' && <UpcomingDays days={state.days} today={state.days[0].date} />}

      <section id="faq" className="rd-section">
        <SectionHead Icon={HelpCircle}>{t('seo_faq_title')}</SectionHead>
        <dl className="alx-faq">
          {FAQ.map(n => (
            <div key={n}>
              <dt>{t(`almanax_faq_${n}_q`)}</dt>
              <dd>{t(`almanax_faq_${n}_a`)}</dd>
            </div>
          ))}
        </dl>
        <p className="rd-muted alx-source">{t('almanax_source')}</p>
      </section>
      <JsonLd data={faqLd} />
    </Reading>
  )
}

export default AlmanaxPage
