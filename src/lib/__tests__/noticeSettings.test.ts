// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { isNoticeOn, NOTICES, setNoticeOn, useNoticeOn } from '../noticeSettings.ts'

const KEY = 'dofus-forge-hidden-notices'
afterEach(() => localStorage.clear())

describe('notice settings', () => {
  it('starts with every notice on', () => {
    expect(NOTICES.every(isNoticeOn)).toBe(true)
  })

  it('saves a notice turned off on this device, and only that one', () => {
    setNoticeOn('almanax', false)
    expect(isNoticeOn('almanax')).toBe(false)
    expect(isNoticeOn('recommended')).toBe(true)
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(['almanax'])
    setNoticeOn('almanax', true)
    expect(isNoticeOn('almanax')).toBe(true)
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual([])
  })

  it('treats a corrupt saved value as everything on', () => {
    localStorage.setItem(KEY, '{not json')
    expect(isNoticeOn('events')).toBe(true)
    localStorage.setItem(KEY, '{"events":true}')
    expect(isNoticeOn('events')).toBe(true)
  })

  it('updates components as soon as a notice changes', () => {
    const { result } = renderHook(() => useNoticeOn('language'))
    expect(result.current).toBe(true)
    act(() => setNoticeOn('language', false))
    expect(result.current).toBe(false)
    // Another tab changed it.
    localStorage.setItem(KEY, '[]')
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: KEY })) })
    expect(result.current).toBe(true)
  })
})
