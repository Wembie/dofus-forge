import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Copy, Lock, Share2 } from 'lucide-react'
import { useClassName } from '@/features/class-picker/useClassName.ts'
import { useToastStore } from '@/store/toastStore.ts'
import { track } from '@/lib/analytics.ts'
import { buildDetailUrl, copyText } from './buildLink.ts'
import { buildCardUrl, shareText, shortBuildUrl, type ShareFormat } from './shareText.ts'
import { fetchShareTarget, type ShareTarget } from './shareTarget.ts'
import './share-options.css'

const FORMATS: ShareFormat[] = ['link', 'bbcode', 'markdown']
const COPIED_MS = 2000

type Props = {
  buildId: string
  /** What the page already knows, so the options show before the short code arrives. */
  initial?: Omit<ShareTarget, 'short_code'>
  /** Where the menu is, for analytics. */
  from: 'build_detail' | 'workshop'
  /** The device's own share sheet, offered next to the copy formats when there is one. */
  onNativeShare?: () => void
}

/**
 * A saved build's share options: its short link, a BBCode post for forums
 * and a Markdown post for Reddit and Discord, with a preview of exactly
 * what gets pasted. Private builds get no link, and are told why.
 */
export function BuildShareOptions({ buildId, initial, from, onNativeShare }: Props) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language.slice(0, 2)
  const [target, setTarget] = useState<ShareTarget | null | undefined>(undefined)
  const [format, setFormat] = useState<ShareFormat>('link')
  const [copied, setCopied] = useState<ShareFormat | null>(null)
  const previewRef = useRef<HTMLPreElement>(null)
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])
  const baseId = useId()

  useEffect(() => {
    let live = true
    void fetchShareTarget(buildId).then(row => { if (live) setTarget(row) })
    return () => { live = false }
  }, [buildId])

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(null), COPIED_MS)
    return () => clearTimeout(timer)
  }, [copied])

  const build = target ?? initial
  const classLabel = useClassName(build?.class_slug)
  const loading = target === undefined

  if (!build) {
    return <p className="share-options-note">{t(loading ? 'share_links_loading' : 'share_links_error')}</p>
  }

  if (build.visibility === 'private') {
    return (
      <div className="share-options-private" role="note">
        <Lock size={18} aria-hidden="true" />
        <div>
          <p className="share-options-private-title">{t('share_links_private_title')}</p>
          <p>{t('share_links_private_body')}</p>
        </div>
      </div>
    )
  }

  const code = target?.short_code ?? null
  // A build the server has not coded (a deploy ahead of its migration) or
  // that could not be read again shares its full page link: never a dead
  // short link.
  const url = code ? shortBuildUrl(location.origin, code) : buildDetailUrl(build.id, lang)
  const text = loading ? t('share_links_loading') : shareText(format, {
    url,
    image: buildCardUrl(location.origin, lang, build.id, build.updated_at),
    name: build.name,
    classLabel: classLabel || build.class_slug,
    levelLabel: t('level_short', { level: build.level }),
    imageLabel: t('share_links_image_label'),
  })
  const isCopied = copied === format

  async function copy() {
    if (await copyText(text)) {
      setCopied(format)
      useToastStore.getState().addToast(t(`share_links_copied_toast_${format}`))
      track('share_link', { from, format, short: code ? 1 : 0 })
      return
    }
    // The text stays selected, so the reader can copy it by hand.
    const node = previewRef.current
    const selection = node ? window.getSelection() : null
    if (node && selection) {
      const range = document.createRange()
      range.selectNodeContents(node)
      selection.removeAllRanges()
      selection.addRange(range)
    }
    useToastStore.getState().addToast(t('share_links_copy_error'), '!')
  }

  function onTabKey(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? FORMATS.length - 1
      : step ? (FORMATS.indexOf(format) + step + FORMATS.length) % FORMATS.length : -1
    if (index < 0) return
    event.preventDefault()
    setFormat(FORMATS[index])
    tabRefs.current[index]?.focus()
  }

  return (
    <div className="share-options">
      <div className="share-options-tabs" role="tablist" aria-label={t('share_links_formats')} onKeyDown={onTabKey}>
        {FORMATS.map((f, i) => (
          <button key={f} ref={el => { tabRefs.current[i] = el }} type="button" role="tab" id={`${baseId}-tab-${f}`}
            aria-selected={format === f} aria-controls={`${baseId}-panel`} tabIndex={format === f ? 0 : -1}
            onClick={() => setFormat(f)}>
            {t(`share_links_tab_${f}`)}
          </button>
        ))}
      </div>

      <div className="share-options-panel" role="tabpanel" id={`${baseId}-panel`} aria-labelledby={`${baseId}-tab-${format}`}>
        <p className="share-options-hint">{t(`share_links_hint_${format}`)}</p>
        <div className="share-options-preview">
          <span className="share-options-preview-label" id={`${baseId}-preview`}>{t('share_links_preview')}</span>
          <pre ref={previewRef} tabIndex={0} aria-labelledby={`${baseId}-preview`} aria-busy={loading}
            className={format === 'link' ? 'is-link' : undefined}>{text}</pre>
        </div>
        {format !== 'link' && (
          <img className="share-options-card" src={buildCardUrl(location.origin, lang, build.id, build.updated_at)}
            alt={t('share_links_card_alt', { name: build.name })} width={1200} height={630} loading="lazy" decoding="async" />
        )}
        <div className="share-options-actions">
          <button type="button" className={`site-primary share-options-copy${isCopied ? ' is-copied' : ''}`} onClick={() => void copy()}
            disabled={loading}>
            {isCopied ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
            {isCopied ? t('share_links_copied') : t(`share_links_copy_${format}`)}
          </button>
          {onNativeShare && (
            <button type="button" className="share-options-native" onClick={onNativeShare}>
              <Share2 size={17} aria-hidden="true" />{t('share_links_native')}
            </button>
          )}
        </div>
        <span className="sr-only" role="status" aria-live="polite">{isCopied ? t(`share_links_copied_toast_${format}`) : ''}</span>
      </div>
    </div>
  )
}
