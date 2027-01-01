import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { dataRev } from '../lib/data-rev.ts'

let dir: string
const write = (file: string, body: unknown) => writeFileSync(join(dir, file), JSON.stringify(body))
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'df-rev-'))
  mkdirSync(join(dir, 'en', 'spells'), { recursive: true })
  write('version.json', { gameVersion: '3.8.4.9' })
  write('en/spells/iop.json', { spells: [1] })
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('dataRev', () => {
  it('changes when a file is corrected under the same game version', () => {
    const before = dataRev(dir)
    expect(before).toMatch(/^[0-9a-f]{10}$/)
    expect(dataRev(dir)).toBe(before)
    write('en/spells/iop.json', { spells: [2] })
    expect(dataRev(dir)).not.toBe(before)
  })

  it('ignores files that are not data', () => {
    const before = dataRev(dir)
    writeFileSync(join(dir, 'icon.png'), 'x')
    expect(dataRev(dir)).toBe(before)
  })
})
