// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useKeptViews } from '../useKeptViews.ts'

describe('useKeptViews', () => {
  it('shows one view and keeps every visited view open', () => {
    const { result } = renderHook(() => useKeptViews<'equipment' | 'stats'>('equipment'))
    expect(result.current.view).toBe('equipment')
    expect([...result.current.opened]).toEqual(['equipment'])

    act(() => result.current.show('stats'))
    expect(result.current.view).toBe('stats')
    expect([...result.current.opened]).toEqual(['equipment', 'stats'])

    const opened = result.current.opened
    act(() => result.current.show('equipment'))
    expect(result.current.view).toBe('equipment')
    // Already open: same set, nothing remounts.
    expect(result.current.opened).toBe(opened)
  })
})
