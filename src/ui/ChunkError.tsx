import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshCw, X } from 'lucide-react'

/**
 * Stands in for a window or panel whose code could not load: says so and
 * offers a reload, instead of a button that seems dead or the error screen.
 * Closing it calls the window's own onClose when it has one.
 */
export function ChunkError(props: { onClose?: () => void }) {
  const { t } = useTranslation()
  const [dismissed, setDismissed] = useState(false)
  if (dismissed) return null
  const close = () => {
    setDismissed(true)
    if (typeof props.onClose === 'function') props.onClose()
  }
  return (
    <div className="site-update" role="alert">
      <RefreshCw size={17} aria-hidden="true" />
      <span>
        <b>{t('chunk_error_title')}</b>
        <small>{t('chunk_error_hint')}</small>
      </span>
      <button type="button" className="site-primary" onClick={() => window.location.reload()}>
        {t('update_reload')}
      </button>
      <button type="button" className="site-icon" onClick={close} aria-label={t('dismiss')}>
        <X size={17} />
      </button>
    </div>
  )
}
