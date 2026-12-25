import { describe, expect, it } from 'vitest'
import { eventCountdown, formatEventDates, formatTimeLeft } from './api.ts'

const christmas = { startsAt: '2026-12-24T00:00:00Z', endsAt: '2026-12-25T00:00:00Z' }
const at = (iso: string) => Date.parse(iso)

describe('event dates in local time', () => {
  it('shows the close as the local day and hour with the zone name, not UTC', () => {
    const { end } = formatEventDates(christmas, 'es', 'America/Bogota')
    expect(end).toContain('24')
    expect(end).toContain('19:00')
    expect(end).toContain('GMT-5')
  })

  it('keeps UTC readers on UTC and permanent events without an end', () => {
    expect(formatEventDates(christmas, 'en', 'UTC').end).toContain('00:00')
    expect(formatEventDates({ ...christmas, endsAt: null }, 'en', 'UTC').end).toBeNull()
  })
})

describe('formatTimeLeft', () => {
  const HOUR = 3_600_000
  it('counts days from two days on, then hours, then minutes', () => {
    expect(formatTimeLeft(3 * 24 * HOUR + 5 * HOUR, 'en')).toBe('in 3 days')
    expect(formatTimeLeft(30 * HOUR, 'en')).toBe('in 30 hours')
    expect(formatTimeLeft(5 * HOUR + 59 * 60_000, 'en')).toBe('in 5 hours')
    expect(formatTimeLeft(90_000, 'en')).toBe('in 2 minutes')
    expect(formatTimeLeft(10_000, 'en')).toBe('in 1 minute')
  })

  it('is written in the visitor language', () => {
    expect(formatTimeLeft(5 * HOUR, 'es')).toBe('dentro de 5 horas')
    expect(formatTimeLeft(5 * HOUR, 'fr')).toBe('dans 5 heures')
    expect(formatTimeLeft(5 * HOUR, 'pt')).toBe('em 5 horas')
  })
})

describe('eventCountdown', () => {
  it('counts down to the close of an active event and flags its last day', () => {
    const active = { ...christmas, state: 'active' as const }
    expect(eventCountdown(active, at('2026-12-24T19:00:00Z'))).toEqual({ key: 'cosmetic_closes_in', ms: 5 * 3_600_000, urgent: true })
    const long = { ...active, endsAt: '2026-12-30T00:00:00Z' }
    expect(eventCountdown(long, at('2026-12-24T19:00:00Z'))?.urgent).toBe(false)
  })

  it('counts down to the opening of a scheduled event', () => {
    const scheduled = { ...christmas, state: 'scheduled' as const }
    expect(eventCountdown(scheduled, at('2026-12-23T00:00:00Z'))).toEqual({ key: 'cosmetic_opens_in', ms: 24 * 3_600_000, urgent: false })
  })

  it('shows nothing for ended, permanent or already-passed events', () => {
    expect(eventCountdown({ ...christmas, state: 'ended' }, at('2026-12-26T00:00:00Z'))).toBeNull()
    expect(eventCountdown({ ...christmas, endsAt: null, state: 'active' }, at('2026-12-24T01:00:00Z'))).toBeNull()
    expect(eventCountdown({ ...christmas, state: 'active' }, at('2026-12-25T00:00:01Z'))).toBeNull()
  })
})
