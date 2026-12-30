import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

// Site keys are meant to be public (same model as reCAPTCHA) — only the
// secret, which validates the token server-side, is sensitive, and that one
// lives only in Supabase's Auth settings, never in the client.
const SITE_KEY = '0x4AAAAAAFRW1DVVsMlpYu0i'

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js'

type TurnstileWidgetId = string

type TurnstileApi = {
  render: (container: HTMLElement, options: {
    sitekey: string
    callback: (token: string) => void
    'expired-callback'?: () => void
    'error-callback'?: () => void
    theme?: 'light' | 'dark' | 'auto'
  }) => TurnstileWidgetId
  reset: (widgetId: TurnstileWidgetId) => void
  remove: (widgetId: TurnstileWidgetId) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

let scriptPromise: Promise<void> | null = null

function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve()
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_SRC
    script.async = true
    script.defer = true
    const fail = () => {
      scriptPromise = null
      script.remove()
      reject(new Error('Failed to load Turnstile script'))
    }
    // A content blocker may answer with an empty script, which still "loads".
    script.onload = () => { if (window.turnstile) resolve(); else fail() }
    script.onerror = fail
    document.head.appendChild(script)
  })
  return scriptPromise
}

/** Renders a Cloudflare Turnstile challenge and reports the verification
 * token up via onVerify — pass that token as `captchaToken` in the
 * Supabase auth call (signUp/signInWithPassword) that this widget guards. */
export function Turnstile({ onVerify, onExpire }: { onVerify: (token: string) => void; onExpire?: () => void }) {
  const { t } = useTranslation()
  const [failed, setFailed]   = useState(false)
  const [attempt, setAttempt] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const widgetIdRef   = useRef<TurnstileWidgetId | null>(null)

  useEffect(() => {
    let cancelled = false
    loadScript().then(() => {
      if (cancelled || !containerRef.current || !window.turnstile) return
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: SITE_KEY,
        callback: onVerify,
        'expired-callback': onExpire,
        theme: 'dark',
      })
    }).catch(() => { if (!cancelled) setFailed(true) })
    return () => {
      cancelled = true
      if (widgetIdRef.current && window.turnstile) window.turnstile.remove(widgetIdRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt])

  return (
    <>
      <div ref={containerRef} />
      {failed && (
        <div className="access-error" role="alert">
          <p>{t('auth_captcha_load_failed')}</p>
          <button type="button" className="access-text-button" onClick={() => { setFailed(false); setAttempt(n => n + 1) }}>{t('explore_retry')}</button>
        </div>
      )}
    </>
  )
}
