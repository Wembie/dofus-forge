// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import { OwnerBuildBreakdown } from '../OwnerBuildBreakdown.tsx'
import type { BuildBreakdown } from '../buildQuota.ts'

const quota = { used: 5, active_streak: 0, streak_bonus: 0, base_limit: 50, limit: 50 }
const renderWith = (breakdown: BuildBreakdown) => render(
  <MemoryRouter><OwnerBuildBreakdown userId="u1" fetcher={() => Promise.resolve(breakdown)} /></MemoryRouter>,
)

afterEach(cleanup)

describe('OwnerBuildBreakdown', () => {
  it('reminds the owner that private and unlisted builds earn no points', async () => {
    renderWith({ public: 2, unlisted: 1, private: 2, quota })
    expect(await screen.findByText('profile_owner_points_hint')).toBeTruthy()
    expect(screen.getByText('5')).toBeTruthy()
  })

  it('stays quiet when every build is already public', async () => {
    renderWith({ public: 3, unlisted: 0, private: 0, quota: { ...quota, used: 3 } })
    await screen.findByText('profile_owner_title')
    expect(screen.queryByText('profile_owner_points_hint')).toBeNull()
  })
})
