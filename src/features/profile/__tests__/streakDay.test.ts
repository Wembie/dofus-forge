import { describe, expect, it } from 'vitest'
import { formatStreakDayChange, nextStreakDayChange } from '../streakDay.ts'

describe('streak day change', () => {
  it('is the next UTC midnight', () => {
    expect(nextStreakDayChange(Date.parse('2026-12-24T18:30:00Z')).toISOString()).toBe('2026-12-25T00:00:00.000Z')
    expect(nextStreakDayChange(Date.parse('2026-12-31T23:59:59Z')).toISOString()).toBe('2027-01-01T00:00:00.000Z')
  })

  it('is shown as the local hour with its zone', () => {
    const now = Date.parse('2026-12-24T18:30:00Z')
    expect(formatStreakDayChange(now, 'es', 'America/Bogota')).toBe('19:00 GMT-5')
    expect(formatStreakDayChange(now, 'fr', 'Europe/Paris')).toBe('01:00 UTC+1')
  })
})
