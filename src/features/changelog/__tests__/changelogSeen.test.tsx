// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import { CHANGELOG } from '@/data/changelog.ts'
import { WorkshopStatus } from '@/features/workshop/WorkshopBar.tsx'
import { ChangelogModal } from '../ChangelogModal.tsx'
import { CHANGELOG_SEEN_KEY, compareVersions, markChangelogSeen, readChangelogSeen } from '../changelogSeen.ts'

const renderStatus = () => render(<MemoryRouter><WorkshopStatus onChangelog={() => {}} /></MemoryRouter>)

beforeEach(() => localStorage.clear())
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('compareVersions', () => {
  it('compares each part as a number', () => {
    expect(compareVersions('0.4.10', '0.4.9')).toBe(1)
    expect(compareVersions('0.4.9', '0.5.0')).toBe(-1)
    expect(compareVersions('1.0', '1.0.0')).toBe(0)
  })
})

describe('What\'s New unread dot', () => {
  it('a first visit records the current version without a dot', () => {
    renderStatus()
    expect(screen.queryByText('workshop_changelog_unread')).toBeNull()
    expect(readChangelogSeen()).toBe(__APP_VERSION__)
  })

  it('shows the dot when a newer release has not been opened', () => {
    localStorage.setItem(CHANGELOG_SEEN_KEY, '0.0.1')
    renderStatus()
    expect(screen.getByText('workshop_changelog_unread').className).toContain('sr-only')
  })

  it('opening What\'s New clears the dot', () => {
    localStorage.setItem(CHANGELOG_SEEN_KEY, '0.0.1')
    renderStatus()
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
    act(() => { render(<ChangelogModal onClose={() => {}} focusVersion={CHANGELOG[3].version} />) })
    expect(screen.queryByText('workshop_changelog_unread')).toBeNull()
    expect(compareVersions(readChangelogSeen()!, CHANGELOG[0].version)).toBeGreaterThanOrEqual(0)
  })

  it('never moves the stored version back', () => {
    localStorage.setItem(CHANGELOG_SEEN_KEY, '9.9.9')
    markChangelogSeen('0.4.1')
    expect(readChangelogSeen()).toBe('9.9.9')
  })
})
