import type { ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
import { useBuildStore } from '@/store/buildStore.ts'
import { useClassName } from '@/features/class-picker/useClassName.ts'
import { langPathPrefix } from '@/i18n/langPath.ts'
import { BRAND } from '@/data/brand.ts'
import { itemImageUrl } from '@/data/loaders.ts'
import type { LegalDoc } from './legal.ts'
import type { SignInReason } from './requestSignIn.ts'
import './auth.css'

const PAGE: Record<LegalDoc, string> = { terms: 'terms', privacy: 'privacy' }
/** Crimson, Emerald and Turquoise Dofus icons, the story column's ornament. */
const DOFUS = ['/img/item/23001-128.png', '/img/item/23002-128.png', '/img/item/23003-128.png'].map(url => itemImageUrl(url) ?? url)

/** The access window: why an account helps on the left, the form on the right.
 * `hideBuild` drops the story's build line when the form already names the build. */
export function AccessLayout({ onClose, hideBuild = false, children }: { onClose?: () => void; hideBuild?: boolean; children: ReactNode }) {
  const { t } = useTranslation()
  const selectedClass = useBuildStore(s => s.selectedClass)
  const level = useBuildStore(s => s.level)
  const className = useClassName(selectedClass)
  return (
    <div className="access-scroll">
      {onClose && (
        <button type="button" className="access-close" onClick={onClose} aria-label={t('modal_close')}>
          <X size={18} aria-hidden="true" />
        </button>
      )}
      <div className="access-layout">
        <aside className="access-story">
          <div className="access-brand">
            <img src={BRAND.mark} alt="" />
            <span>DOFUS FORGE</span>
          </div>
          <div>
            <p className="access-eyebrow">{t('auth_eyebrow')}</p>
            <h3>{t('auth_story_title')}</h3>
            <p>{t('auth_story_body')}</p>
          </div>
          {selectedClass && !hideBuild && (
            <div className="access-build">
              <span className="access-dot" />
              <div>
                <b>{t('auth_context')}</b>
                <span>{className} · {level}</span>
              </div>
            </div>
          )}
          <div className="access-dofus" aria-hidden="true">
            {DOFUS.map(src => <img key={src} src={src} alt="" loading="lazy" />)}
          </div>
        </aside>
        <section className="access-main" aria-label={t('auth_eyebrow')}>{children}</section>
      </div>
    </div>
  )
}

/** The build left open in the planner, named above the form with what needs the account. */
export function AccessDraft({ id, reason }: { id: string; reason: SignInReason }) {
  const { t } = useTranslation()
  const selectedClass = useBuildStore(s => s.selectedClass)
  const buildName = useBuildStore(s => s.buildName.trim())
  const level = useBuildStore(s => s.level)
  const className = useClassName(selectedClass)
  if (!selectedClass) return null
  const levelText = t('level_short', { level })
  return (
    <div className="access-draft" id={id}>
      <span className="access-dot" aria-hidden="true" />
      <div>
        <b>{buildName || className}</b>
        <span>{buildName ? `${className} · ${levelText}` : levelText}</span>
        <p>{t(reason === 'publish' ? 'auth_draft_publish' : 'auth_draft_save')}</p>
      </div>
    </div>
  )
}

/** One required checkbox per legal document, each linking to its page (a separate
 * consent each: the Terms are a contract, the Privacy Policy an authorization). */
export function AccessLegalChecks({ docs, accepted, onChange }: {
  docs: LegalDoc[]
  accepted: Partial<Record<LegalDoc, boolean>>
  onChange: (doc: LegalDoc, value: boolean) => void
}) {
  const { i18n } = useTranslation()
  const prefix = langPathPrefix(i18n.language)
  return (
    <fieldset className="access-consent">
      {docs.map(doc => (
        <label key={doc}>
          <input type="checkbox" required checked={!!accepted[doc]} onChange={e => onChange(doc, e.target.checked)} />
          <span>
            <Trans i18nKey={`consent_${doc}_label`} components={{ anchor: <a href={`/${prefix}${PAGE[doc]}`} target="_blank" rel="noopener noreferrer" /> }} />
          </span>
        </label>
      ))}
    </fieldset>
  )
}
