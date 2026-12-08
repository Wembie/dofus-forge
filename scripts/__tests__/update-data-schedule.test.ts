import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// GitHub drops scheduled runs under load and ':00' is its busiest minute:
// with '0 * * * *' only 2-3 of 24 daily runs started. The data refresh is
// what opens the version gate on release day, so it must run often and off
// the top of the hour.
const workflow = readFileSync(join(__dirname, '..', '..', '.github', 'workflows', 'update-data.yml'), 'utf8')
const crons = [...workflow.matchAll(/^\s*-\s*cron:\s*'([^']+)'/gm)].map(m => m[1])

describe('update-data schedule', () => {
  it('has exactly one cron entry', () => {
    expect(crons).toHaveLength(1)
  })

  it('runs every hour of every day, more than once an hour, never at minute 0', () => {
    const [minute, hour, dom, month, dow] = crons[0].split(/\s+/)
    expect([hour, dom, month, dow]).toEqual(['*', '*', '*', '*'])
    const minutes = minute.split(',').map(Number)
    expect(minutes.every(m => Number.isInteger(m) && m > 0 && m < 60)).toBe(true)
    expect(minutes.length).toBeGreaterThanOrEqual(2)
  })

  it('can still be run by hand, with a force option', () => {
    expect(workflow).toMatch(/workflow_dispatch:\s*\n\s*inputs:\s*\n\s*force:/)
  })
})
