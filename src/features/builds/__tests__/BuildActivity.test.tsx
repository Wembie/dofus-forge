// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import i18n from 'i18next'
import '@/test/i18n.ts'
import { BuildActivity, type BuildActivityValues } from '../BuildActivity.tsx'

// Published late at night in UTC: the previous day in the Americas, so a
// time-zone-dependent prerender would not match the visitor's hydration.
const activity: BuildActivityValues = {
  avg_rating: 0, rating_count: 0, like_count: 0, view_count: 0, comment_count: 0,
  created_at: '2026-12-23T03:53:01.172689+00:00', game_version: null, created_game_version: null,
} as unknown as BuildActivityValues

const day = (timeZone?: string) => new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short', year: 'numeric', ...(timeZone ? { timeZone } : {}) }).format(new Date(activity.created_at))

afterEach(cleanup)

describe('BuildActivity date', () => {
  it('prerenders the publish date in UTC, the time zone the static pages are built in', () => {
    const html = renderToString(<BuildActivity activity={activity} />)
    expect(html).toContain(`>${day('UTC')}</time>`)
  })

  it('shows the date in the visitor time zone once mounted', () => {
    const { container } = render(<BuildActivity activity={activity} />)
    expect(container.querySelector('time')?.textContent).toBe(day())
  })
})
