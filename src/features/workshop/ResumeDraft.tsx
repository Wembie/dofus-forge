import { useTranslation } from 'react-i18next'
import { History, X } from 'lucide-react'
import { useClassName } from '@/features/class-picker/useClassName.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import type { DraftOffer } from '@/features/share/buildDraft.ts'
import './workshop-continuity.css'

/** "Resume your last build": shown on a clean visit to the planner when a
 * build from an earlier visit is kept on this device. Never loads by itself. */
export function ResumeDraft({ offer, onResume, onDismiss }: { offer: DraftOffer; onResume: () => void; onDismiss: () => void }) {
  const { t } = useTranslation()
  const className = useClassName(offer.snap.c)
  const ready = useBuildStore(s => s._equipment.length > 0)
  const name = offer.snap.n || className
  return (
    <div className="workshop-resume" role="region" aria-label={t('workshop_resume_title')}>
      <History size={16} aria-hidden="true" />
      <p>
        <strong>{t('workshop_resume_title')}</strong>
        <span>{t('workshop_resume_summary', { name, level: offer.snap.l })}</span>
      </p>
      <button type="button" className="workshop-resume-load" onClick={onResume} disabled={!ready}>
        {t('workshop_resume_action')}
      </button>
      <button type="button" className="workshop-resume-dismiss" onClick={onDismiss} aria-label={t('workshop_resume_dismiss')} title={t('workshop_resume_dismiss')}>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  )
}
