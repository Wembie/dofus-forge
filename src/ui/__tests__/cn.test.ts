import { describe, expect, it } from 'vitest'
import { execSync } from 'node:child_process'
import { cn } from '../cn.ts'

describe('cn', () => {
  it('joins class names and drops empty ones', () => {
    expect(cn('a', false, null, undefined, '', 'b', { c: true, d: false }, ['e'])).toBe('a b c e')
  })

  it('keeps tailwind-merge out of the app code', () => {
    let out = ''
    try { out = execSync('git grep -l "from .tailwind-merge" -- src', { encoding: 'utf8' }) } catch { /* exit 1: no match */ }
    const hits = out.split('\n').filter(Boolean)
    expect(hits.filter(f => !f.includes('__tests__'))).toEqual([])
  })
})
