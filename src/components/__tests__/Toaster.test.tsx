// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useToastStore, TOAST_MS } from '@/store/toastStore.ts'
import { Toaster } from '../Toaster.tsx'

beforeEach(() => {
  vi.useFakeTimers()
  useToastStore.setState({ toasts: [] })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('Toaster', () => {
  it('runs a toast action from its button and closes the toast', () => {
    const onRun = vi.fn()
    render(<Toaster />)
    act(() => useToastStore.getState().addToast('Build reset', '↺', { action: { label: 'Undo', onRun } }))
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(onRun).toHaveBeenCalledTimes(1)
    expect(useToastStore.getState().toasts).toHaveLength(0)
  })

  it('renders plain toasts without a button and closes them after the usual delay', () => {
    render(<Toaster />)
    act(() => useToastStore.getState().addToast('Saved'))
    expect(screen.getByText('Saved')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
    act(() => { vi.advanceTimersByTime(TOAST_MS) })
    expect(useToastStore.getState().toasts).toHaveLength(0)
  })
})
