type Scheduler = { yield?: () => Promise<void> }

/** Ends the current task so input and painting can run before the next step:
 * a long job split with it shows up as several short tasks instead of one
 * long one. scheduler.yield keeps the continuation ahead of other queued work. */
export function yieldToMain(): Promise<void> {
  const scheduler = (globalThis as { scheduler?: Scheduler }).scheduler
  if (typeof scheduler?.yield === 'function') return scheduler.yield()
  return new Promise(resolve => setTimeout(resolve, 0))
}

/** Runs `run` once the browser is idle (or after `timeout` ms at the latest). */
export function whenIdle(run: () => void, timeout = 2000): () => void {
  if (typeof requestIdleCallback === 'function') {
    const id = requestIdleCallback(run, { timeout })
    return () => cancelIdleCallback(id)
  }
  const id = setTimeout(run, 1)
  return () => clearTimeout(id)
}
