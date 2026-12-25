// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import '@/test/i18n.ts'
import i18next from 'i18next'
import { EventCountdown } from './EventCountdown.tsx'
import { useCosmeticsStore } from './store.ts'

const event = { state: 'active' as const, startsAt: '2026-12-24T00:00:00Z', endsAt: '2026-12-25T00:00:00Z', serverNow: '2026-12-24T19:00:00Z' }

beforeEach(() => {
  vi.useFakeTimers()
  i18next.addResource('es', 'translation', 'cosmetic_closes_in', 'Cierra {{time}}')
  i18next.addResource('es', 'translation', 'cosmetic_opens_in', 'Abre {{time}}')
  // Fake timers start performance.now() at 0, which the store reads as "never loaded".
  vi.advanceTimersByTime(1)
  useCosmeticsStore.setState({ loadedAt: performance.now() })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('EventCountdown', () => {
  it('counts from the server clock, not the device clock', () => {
    vi.setSystemTime(new Date('2030-01-01T00:00:00Z'))
    render(<EventCountdown event={event} />)
    expect(screen.getByText('Cierra dentro de 5 horas').className).toContain('is-urgent')
  })

  it('keeps counting as time passes', () => {
    render(<EventCountdown event={event} />)
    act(() => { vi.advanceTimersByTime(4 * 3_600_000 + 30_000) })
    expect(screen.getByText('Cierra dentro de 60 minutos')).toBeTruthy()
  })

  it('announces when a scheduled event opens', () => {
    render(<EventCountdown event={{ ...event, state: 'scheduled', startsAt: '2026-12-28T19:00:00Z' }} />)
    expect(screen.getByText('Abre dentro de 4 días')).toBeTruthy()
  })

  it('renders nothing once the event has ended', () => {
    const { container } = render(<EventCountdown event={{ ...event, state: 'ended' }} />)
    expect(container.textContent).toBe('')
  })
})
