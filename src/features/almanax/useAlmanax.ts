import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { fetchAlmanax } from './api.ts'
import { isAlmanaxLang, nextParisMidnight, parisDate, type AlmanaxDay, type AlmanaxLang } from './almanax.ts'

export type AlmanaxState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; days: AlmanaxDay[]; stale: boolean }

export const almanaxLang = (language: string): AlmanaxLang => {
  const code = language.slice(0, 2)
  return isAlmanaxLang(code) ? code : 'en'
}

/** The current time, refreshed every `everyMs` and right at the next Paris midnight. */
export function useNow(everyMs: number): number | null {
  // null until mounted: the page is prerendered, the clock is the visitor's.
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    setNow(Date.now())
    const tick = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(tick)
  }, [everyMs])
  useEffect(() => {
    if (now === null) return
    const wait = nextParisMidnight(now) - now + 500
    const rollover = setTimeout(() => setNow(Date.now()), Math.min(wait, 2 ** 31 - 1))
    return () => clearTimeout(rollover)
  }, [now])
  return now
}

/**
 * Today's Almanax onwards, in the site's language. Loads after mount, and
 * again when the Paris day turns over while the page stays open.
 */
export function useAlmanax(language: string, now: number | null): AlmanaxState & { retry: () => void } {
  const lang = almanaxLang(language)
  const today = now === null ? null : parisDate(now)
  const [state, setState] = useState<AlmanaxState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (today === null) return
    let live = true
    setState(prev => (prev.status === 'ready' ? prev : { status: 'loading' }))
    fetchAlmanax(lang).then(
      payload => { if (live) setState({ status: 'ready', days: payload.days, stale: payload.stale === true }) },
      () => { if (live) setState({ status: 'error' }) },
    )
    return () => { live = false }
  }, [lang, today, attempt])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt(n => n + 1)
  }, [])

  if (state.status === 'ready' && today) {
    const days = state.days.filter(d => d.date >= today)
    if (!days.length) return { status: 'loading', retry }
    return { ...state, days, retry }
  }
  return { ...state, retry }
}

/** "5 h 12 min" until the next change, as translation parts. */
export function countdownParts(ms: number): { key: 'almanax_duration_hm' | 'almanax_duration_m' | 'almanax_duration_soon'; h: number; m: number } {
  const minutes = Math.floor(Math.max(0, ms) / 60_000)
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (minutes < 1) return { key: 'almanax_duration_soon', h, m }
  return { key: h ? 'almanax_duration_hm' : 'almanax_duration_m', h, m }
}

/** Formats a Paris calendar day (yyyy-mm-dd) without shifting it to the visitor's zone. */
export function useDayFormat(options: Intl.DateTimeFormatOptions) {
  const { i18n } = useTranslation()
  const key = JSON.stringify(options)
  return useMemo(() => {
    const format = new Intl.DateTimeFormat(i18n.language, { ...options, timeZone: 'UTC' })
    return (date: string) => format.format(new Date(`${date}T00:00:00Z`))
  }, [i18n.language, key]) // eslint-disable-line react-hooks/exhaustive-deps
}
