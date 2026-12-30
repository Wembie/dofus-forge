import { describe, it, expect, vi, afterEach } from 'vitest'
import { whenIdle, yieldToMain } from '../yieldToMain.ts'

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('yieldToMain', () => {
  it('uses scheduler.yield when the browser has it', async () => {
    const y = vi.fn(async () => {})
    vi.stubGlobal('scheduler', { yield: y })
    await yieldToMain()
    expect(y).toHaveBeenCalledOnce()
  })

  it('falls back to a macrotask', async () => {
    vi.stubGlobal('scheduler', undefined)
    vi.useFakeTimers()
    let done = false
    void yieldToMain().then(() => { done = true })
    await Promise.resolve()
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(0)
    expect(done).toBe(true)
  })
})

describe('whenIdle', () => {
  it('waits for an idle callback, with a deadline, and can be cancelled', () => {
    const ric = vi.fn((_cb: IdleRequestCallback, _opts?: IdleRequestOptions) => 7)
    const cancel = vi.fn()
    vi.stubGlobal('requestIdleCallback', ric)
    vi.stubGlobal('cancelIdleCallback', cancel)
    const run = vi.fn()
    const stop = whenIdle(run, 1500)
    expect(ric.mock.calls[0][1]).toEqual({ timeout: 1500 })
    expect(run).not.toHaveBeenCalled()
    ric.mock.calls[0][0]({} as IdleDeadline)
    expect(run).toHaveBeenCalledOnce()
    stop()
    expect(cancel).toHaveBeenCalledWith(7)
  })

  it('runs on a timer where idle callbacks do not exist', () => {
    vi.stubGlobal('requestIdleCallback', undefined)
    vi.useFakeTimers()
    const run = vi.fn()
    whenIdle(run)
    vi.advanceTimersByTime(5)
    expect(run).toHaveBeenCalledOnce()
  })
})
