import { describe, expect, it, vi } from 'vitest'
import { DEPLOY_ATTEMPTS, deployWithRetry, retryDelaySeconds } from '../deploy-worker.ts'

/** A deploy that fails `failures` times, then succeeds. */
function flakyDeploy(failures: number) {
  let calls = 0
  return vi.fn(() => ++calls > failures)
}

describe('deployWithRetry', () => {
  it('deploys once and never waits when the first attempt succeeds', async () => {
    const deploy = flakyDeploy(0)
    const wait = vi.fn(async () => {})
    expect(await deployWithRetry(deploy, wait, DEPLOY_ATTEMPTS, () => {})).toBe(1)
    expect(deploy).toHaveBeenCalledTimes(1)
    expect(wait).not.toHaveBeenCalled()
  })

  it('retries after a failed asset upload and reports the attempt that succeeded', async () => {
    const deploy = flakyDeploy(2)
    const wait = vi.fn(async () => {})
    const log = vi.fn()
    expect(await deployWithRetry(deploy, wait, DEPLOY_ATTEMPTS, log)).toBe(3)
    expect(deploy).toHaveBeenCalledTimes(3)
    expect(wait.mock.calls).toEqual([[30], [60]])
    expect(log).toHaveBeenCalledTimes(2)
    expect(log.mock.calls[0][0]).toContain('attempt 1 of 3')
  })

  it('gives up after every attempt fails, without waiting after the last one', async () => {
    const deploy = flakyDeploy(Infinity)
    const wait = vi.fn(async () => {})
    expect(await deployWithRetry(deploy, wait, DEPLOY_ATTEMPTS, () => {})).toBeNull()
    expect(deploy).toHaveBeenCalledTimes(DEPLOY_ATTEMPTS)
    expect(wait).toHaveBeenCalledTimes(DEPLOY_ATTEMPTS - 1)
  })

  it('waits longer after each failure', () => {
    expect([1, 2].map(retryDelaySeconds)).toEqual([30, 60])
  })
})
