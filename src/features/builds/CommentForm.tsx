import { useId, useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { postComment } from '@/features/builds/api.ts'

export const COMMENT_MAX = 2000

/** The new-comment box of a build page. Its text lives here, so typing
 * re-renders only this form and not the whole build page. */
export function CommentForm({ buildId, userId, onPosted }: { buildId: string; userId: string; onPosted: () => void }) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const [text, setText] = useState('')
  const [failed, setFailed] = useState(false)
  const [posting, setPosting] = useState(false)
  const nf = useMemo(() => new Intl.NumberFormat(i18n.language === 'es' ? 'es-CO' : i18n.language), [i18n.language])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const content = text.trim()
    if (!content || posting) return
    setPosting(true)
    setFailed(false)
    const { error } = await postComment(buildId, userId, content)
    setPosting(false)
    // The text stays in the box so nothing typed is lost.
    if (error) { setFailed(true); return }
    setText('')
    onPosted()
  }

  return (
    <form className="detail-comment-form" onSubmit={handleSubmit}>
      <label htmlFor={id} className="sr-only">{t('build_detail_comment_placeholder')}</label>
      <textarea id={id} rows={3} maxLength={COMMENT_MAX} value={text}
        placeholder={t('build_comment_placeholder')} onChange={e => setText(e.target.value)}
        aria-describedby={`${id}-count`} />
      {failed && <p className="detail-comment-error" role="alert">{t('build_comment_error')}</p>}
      <div>
        <small id={`${id}-count`} className="detail-count">{nf.format(text.length)} / {nf.format(COMMENT_MAX)}</small>
        <button type="submit" className="site-primary" disabled={posting || !text.trim()}>
          {posting ? t('build_detail_posting') : t('build_detail_comment_submit')}
        </button>
      </div>
    </form>
  )
}
