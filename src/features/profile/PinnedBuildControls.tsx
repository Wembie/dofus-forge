import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Check, Copy, Pin, PinOff, Radio } from 'lucide-react'
import { useAuthStore } from '@/store/authStore.ts'
import { useToastStore } from '@/store/toastStore.ts'
import { copyText } from '@/features/share/buildLink.ts'
import { langPathPrefix } from '@/i18n/langPath.ts'
import type { BuildVisibility } from '@/features/builds/api.ts'
import './pinnedBuild.css'

/** The streamer link: /u/<name>/stuff, which the Worker sends to the pinned build. */
function streamerLinkUrl(username: string, lang: string): string {
  return `${location.origin}${import.meta.env.BASE_URL}${langPathPrefix(lang)}u/${encodeURIComponent(username)}/stuff`
}

/**
 * Owner-only panel on a build page: pin the build to the public profile (or
 * unpin it) and copy the streamer link. Only public and unlisted builds can be
 * pinned; the database refuses anything else (PINNED_BUILD_NOT_ALLOWED).
 */
export function PinnedBuildControls({ buildId, visibility }: { buildId: string; visibility: BuildVisibility }) {
  const { t, i18n } = useTranslation()
  const profile = useAuthStore(s => s.profile)
  const updateProfile = useAuthStore(s => s.updateProfile)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const titleId = useId()
  if (!profile) return null

  const pinned = profile.pinned_build_id === buildId
  const otherPinned = !pinned && !!profile.pinned_build_id
  const pinnable = visibility !== 'private'
  const prefix = langPathPrefix(i18n.language)
  const link = streamerLinkUrl(profile.username, i18n.language)
  const toast = useToastStore.getState().addToast

  async function togglePin() {
    setBusy(true)
    const { error } = await updateProfile({ pinned_build_id: pinned ? null : buildId })
    setBusy(false)
    if (error) {
      toast(t(/PINNED_BUILD_NOT_ALLOWED/.test(error) ? 'pin_error_not_allowed' : 'pin_error'), '!')
      return
    }
    toast(t(pinned ? 'pin_removed' : 'pin_done'))
  }

  async function copyLink() {
    if (await copyText(link)) {
      setCopied(true)
      toast(t('pin_stream_copied'))
      window.setTimeout(() => setCopied(false), 2000)
    } else {
      toast(t('build_share_copy_error'), '!')
    }
  }

  return (
    <section className={'pin-panel' + (pinned ? ' is-pinned' : '')} aria-labelledby={titleId}>
      <div className="pin-panel-main">
        <span className="pin-panel-icon" aria-hidden="true"><Pin size={18} /></span>
        <div className="pin-panel-copy">
          <h2 id={titleId}>{t(pinned ? 'pin_title_on' : 'pin_title_off')}</h2>
          <p>
            {!pinnable ? t('pin_private_hint')
              : pinned ? t('pin_on_hint')
              : otherPinned ? t('pin_replace_hint')
              : t('pin_off_hint')}
            {pinnable && visibility === 'unlisted' && !pinned && <> {t('pin_unlisted_hint')}</>}
          </p>
          {pinned && (
            <Link className="pin-panel-profile" to={`/${prefix}u/${profile.username}`}>{t('pin_view_profile')}</Link>
          )}
        </div>
        {pinnable && (
          <button type="button" className={pinned ? 'pin-panel-toggle' : 'pin-panel-toggle site-primary'} onClick={() => void togglePin()}
            disabled={busy} aria-pressed={pinned}>
            {pinned ? <PinOff size={16} aria-hidden="true" /> : <Pin size={16} aria-hidden="true" />}
            {t(pinned ? 'pin_unpin' : otherPinned ? 'pin_replace' : 'pin_pin')}
          </button>
        )}
      </div>
      <div className="pin-panel-stream">
        <Radio size={15} aria-hidden="true" />
        <div>
          <span className="pin-panel-label">{t('pin_stream_label')}</span>
          <code translate="no">{link.replace(/^https?:\/\//, '')}</code>
          <small>{t('pin_stream_hint')}</small>
        </div>
        <button type="button" onClick={() => void copyLink()} aria-label={t('pin_stream_copy')}>
          {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
          <span>{t(copied ? 'pin_stream_copied_short' : 'pin_stream_copy_short')}</span>
        </button>
      </div>
    </section>
  )
}

export default PinnedBuildControls
