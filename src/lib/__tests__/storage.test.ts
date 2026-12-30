// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getCharacterMode, setCharacterMode, MOTION_SETTINGS_EVENT } from '../motionSettings.ts'
import { isSoundEnabled, setSoundEnabled, SOUND_EVENT_NAME } from '../sound.ts'
import { getSidebarSide, setSidebarSide, LAYOUT_SETTINGS_EVENT } from '../layoutSettings.ts'
import { getCurrentTheme, toggleTheme, THEME_EVENT_NAME } from '@/ui/ThemeToggle.tsx'

afterEach(() => { vi.restoreAllMocks(); localStorage.clear() })

const cases = [
  { name: 'character mode', event: MOTION_SETTINGS_EVENT, change: () => setCharacterMode('2d'), read: getCharacterMode, expected: '2d' },
  { name: 'sound', event: SOUND_EVENT_NAME, change: () => setSoundEnabled(true), read: isSoundEnabled, expected: true },
  { name: 'sidebar side', event: LAYOUT_SETTINGS_EVENT, change: () => setSidebarSide('left'), read: getSidebarSide, expected: 'left' },
  { name: 'theme', event: THEME_EVENT_NAME, change: toggleTheme, read: getCurrentTheme, expected: 'light' },
]

describe('settings when the browser refuses to store them', () => {
  it.each(cases)('$name still changes for this page', ({ event, change, read, expected }) => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
    const changed = vi.fn()
    window.addEventListener(event, changed, { once: true })
    change()
    expect(changed).toHaveBeenCalledOnce()
    expect(read()).toBe(expected)
  })

  it('a later write that works is the one kept', () => {
    const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
    setSidebarSide('left')
    blocked.mockRestore()
    setSidebarSide('right')
    expect(getSidebarSide()).toBe('right')
    expect(localStorage.getItem('dofus-forge-sidebar-side')).toBe('right')
  })
})
