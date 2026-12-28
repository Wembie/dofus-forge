import { useSyncExternalStore } from 'react'
import { readLocal } from '@/lib/storage.ts'

/** Offers and panels the site shows on its own; each can be
 * turned off in Settings. All are on until the visitor turns one off. */
export const NOTICES = ['recommended', 'resume', 'almanax', 'language', 'events'] as const
export type Notice = typeof NOTICES[number]

const LS_KEY = 'dofus-forge-hidden-notices'
export const NOTICE_SETTINGS_EVENT = 'forge-notice-settings-change'

let cache: { raw: string | null; hidden: ReadonlySet<string> } | null = null

function hidden(): ReadonlySet<string> {
  const raw = readLocal(LS_KEY)
  if (cache?.raw === raw) return cache.hidden
  let list: unknown = []
  try { list = JSON.parse(raw ?? '[]') } catch { /* corrupt value: everything on */ }
  cache = { raw, hidden: new Set(Array.isArray(list) ? list.filter(x => typeof x === 'string') : []) }
  return cache.hidden
}

export const isNoticeOn = (notice: Notice) => !hidden().has(notice)

export function setNoticeOn(notice: Notice, on: boolean) {
  const next = new Set(hidden())
  if (on) next.delete(notice)
  else next.add(notice)
  try { localStorage.setItem(LS_KEY, JSON.stringify([...next])) } catch { /* storage blocked: lasts for this page only */ }
  cache = { raw: readLocal(LS_KEY), hidden: next }
  window.dispatchEvent(new Event(NOTICE_SETTINGS_EVENT))
}

function subscribe(onChange: () => void) {
  window.addEventListener(NOTICE_SETTINGS_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(NOTICE_SETTINGS_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

/** Whether a notice may show. Prerendered pages assume on, then hydration
 * reads this device's choice. */
export function useNoticeOn(notice: Notice): boolean {
  return useSyncExternalStore(subscribe, () => isNoticeOn(notice), () => true)
}
