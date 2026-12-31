// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18n from '@/test/i18n.ts'
import { ScoreHistory } from '../ForgeParts.tsx'

afterEach(cleanup)

i18n.addResources('es', 'translation', {
  optimizer_history_point: '{{score}} puntos · {{time}}',
  optimizer_history_seconds: '{{value}} s',
})

const history = [
  { t: 1, score: -200, milestone: null },
  { t: 3, score: 0, milestone: 'AP 12' },
  { t: 7, score: 450, milestone: 'All goals met' },
]

describe('ScoreHistory', () => {
  it('shows an honest waiting state before the first result', () => {
    const { container } = render(<ScoreHistory history={[]} elapsed={3} />)
    expect(screen.queryByRole('slider')).toBeNull()
    expect(screen.getByRole('img')).toBeTruthy()
    expect(container.querySelector('.fg-history-line')).toBeNull()
    expect(container.querySelector('.fg-history-empty')?.textContent).toContain('optimizer_history_waiting')
  })

  it('keeps a single negative or zero score finite and shows a flat plateau', () => {
    for (const score of [-500, 0]) {
      const { container, unmount } = render(<ScoreHistory history={[{ t: 0, score, milestone: null }]} elapsed={60} />)
      const path = container.querySelector('.fg-history-line')?.getAttribute('d')
      expect(path).not.toMatch(/NaN|Infinity/)
      expect(path).toContain(' H ')
      expect(screen.getByRole('slider').getAttribute('aria-valuemax')).toBe('0')
      unmount()
    }
  })

  it('lets keyboard users inspect improvements and return to the latest score', () => {
    const onDialogKey = vi.fn()
    const { container } = render(<div onKeyDown={onDialogKey}><ScoreHistory history={history} elapsed={12} /></div>)
    const slider = screen.getByRole('slider')
    fireEvent.focus(slider)
    fireEvent.keyDown(slider, { key: 'Home' })
    expect(slider.getAttribute('aria-valuenow')).toBe('0')
    expect(container.querySelector('.fg-history-readout')?.textContent).toBe('-200 puntos · 1 s')
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    expect(slider.getAttribute('aria-valuenow')).toBe('1')
    expect(container.querySelector('.fg-history-event')?.textContent).toBe('AP 12')
    fireEvent.keyDown(slider, { key: 'End' })
    expect(slider.getAttribute('aria-valuenow')).toBe('2')
    fireEvent.keyDown(slider, { key: 'Escape' })
    expect(container.querySelector('.fg-history-cursor')).toBeNull()
    expect(container.querySelector('.fg-history-readout')?.textContent).toBe('450 puntos · 7 s')
    expect(onDialogKey).not.toHaveBeenCalled()
  })

  it('extends elapsed time without inventing an improvement and identifies goal milestones', () => {
    const { container } = render(<ScoreHistory history={history} elapsed={120} />)
    expect(container.querySelector('.fg-history-line')?.getAttribute('d')).toMatch(/H .* V .* H .* V .* H /)
    expect(container.querySelectorAll('.fg-history-mark')).toHaveLength(2)
    expect(container.querySelector('.fg-history-zero')).toBeTruthy()
  })

  it('counts the gain from the first build, up to the selected point', () => {
    const history = [
      { t: 1, score: -200, milestone: null },
      { t: 2, score: -20, milestone: 'AP 12' },
      { t: 6, score: 15, milestone: null },
    ]
    const { container } = render(<ScoreHistory history={history} elapsed={10} />)
    expect(container.querySelector('.fg-history-line')!.getAttribute('d')).not.toMatch(/NaN|Infinity/)
    expect(container.querySelector('.fg-history-gain')?.textContent).toBe('optimizer_history_gain')
    const slider = screen.getByRole('slider')
    fireEvent.focus(slider)
    fireEvent.keyDown(slider, { key: 'Home' })
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    expect(container.querySelector('.fg-history-gain')?.textContent).toBe('optimizer_history_gain')
  })

  it('shows a drop with its sign when the first build meeting every minimum scores less', () => {
    i18n.addResource('es', 'translation', 'optimizer_history_gain', '{{value}} desde el inicio')
    const gainOf = (score: number) => {
      const { container, unmount } = render(<ScoreHistory history={[{ t: 1, score: -20, milestone: null }, { t: 2, score, milestone: 'All goals met' }]} elapsed={10} />)
      const text = container.querySelector('.fg-history-gain')!.textContent
      unmount()
      return text
    }
    expect([gainOf(-750), gainOf(15)]).toEqual(['-730 desde el inicio', '+35 desde el inicio'])
  })
})
