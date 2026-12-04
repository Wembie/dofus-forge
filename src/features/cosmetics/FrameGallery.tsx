import { Check, Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { AccountAvatar } from '@/features/builds/FollowListModal.tsx'
import { StreakFrame } from '@/features/profile/StreakFrame.tsx'
import type { StreakFrameTier } from '@/features/profile/milestones.ts'
import type { FrameDefinition, FrameMode } from './frames.ts'
import type { OwnedCosmetic } from './api.ts'
import { localizedText } from './assets.ts'
import './cosmetics.css'

export function FrameGallery({ mode, selected, onChange, inventory, username, avatar, tier, disabled, frames }: {
  mode: FrameMode; selected: string | null; onChange: (mode: FrameMode, id: string | null) => void
  inventory: OwnedCosmetic[]; username: string; avatar: string | null; tier: StreakFrameTier | null; disabled: boolean
  frames: readonly FrameDefinition[]
}) {
  const { t, i18n } = useTranslation()
  return <div className="cosmetic-frame-gallery">
    <p className="appearance-preview-note">{t('cosmetic_frames_intro')}</p>
    <div className="cosmetic-frame-modes" role="group" aria-label={t('cosmetic_frame_mode')}>
      {(['auto', 'none'] as const).map(value => <label key={value}><input type="radio" name="cosmetic-frame-mode" checked={mode === value} disabled={disabled} onChange={() => onChange(value, null)} />{t(`cosmetic_frame_${value}`)}</label>)}
    </div>
    <div className="appearance-art-grid cosmetic-frame-grid">
      {frames.map(frame => {
        const eligible = inventory.some(i => i.id === frame.id && i.eligible), picked = mode === 'custom' && selected === frame.id
        return <label key={frame.id} className={'appearance-art-card cosmetic-frame-card' + (picked ? ' is-selected' : '') + (!eligible ? ' is-locked' : '')}>
          <StreakFrame tier={tier} frameMode="custom" frameCosmeticId={frame.id}><AccountAvatar username={username} url={avatar} /></StreakFrame>
          <span className="appearance-art-choice"><input type="radio" name="cosmetic-frame-mode" checked={picked} disabled={disabled || !eligible} onChange={() => onChange('custom', frame.id)} />
            <span><strong>{localizedText(frame.name, i18n.language) || t(frame.nameKey)}</strong><small>{eligible ? <Check size={12} aria-hidden="true" /> : <Lock size={12} aria-hidden="true" />}{t(eligible ? 'appearance_exclusive_unlocked' : frame.eventSlug ? 'cosmetic_event_locked_hint' : 'streak_threshold', { count: frame.threshold })}</small></span>
          </span>
        </label>
      })}
    </div>
  </div>
}
