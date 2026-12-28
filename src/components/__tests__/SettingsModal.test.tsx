// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import { isNoticeOn, NOTICES } from '@/lib/noticeSettings.ts'
import { SettingsModal } from '../SettingsModal.tsx'

afterEach(() => { cleanup(); localStorage.clear() })

const open = () => render(<MemoryRouter><SettingsModal open onClose={() => {}} /></MemoryRouter>)

describe('SettingsModal offers and panels', () => {
  it('lists a switch per notice, all on by default', () => {
    open()
    expect(screen.getByText('settings_group_notices')).toBeTruthy()
    for (const notice of NOTICES) {
      expect(screen.getByRole('switch', { name: `settings_notice_${notice}` }).getAttribute('aria-checked')).toBe('true')
    }
  })

  it('turns a notice off and back on', () => {
    open()
    const almanax = screen.getByRole('switch', { name: 'settings_notice_almanax' })
    fireEvent.click(almanax)
    expect(almanax.getAttribute('aria-checked')).toBe('false')
    expect(isNoticeOn('almanax')).toBe(false)
    expect(isNoticeOn('recommended')).toBe(true)
    fireEvent.click(almanax)
    expect(almanax.getAttribute('aria-checked')).toBe('true')
    expect(isNoticeOn('almanax')).toBe(true)
  })
})
