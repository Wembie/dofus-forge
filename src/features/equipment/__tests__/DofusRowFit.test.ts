import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const css = readFileSync(join(__dirname, '..', '..', '..', 'ui', 'design-v04.css'), 'utf8')

const px = (rule: string, prop: string) => {
  const m = rule.match(new RegExp(`(?:^|[;{])\\s*${prop}\\s*:\\s*(-?\\d+(?:\\.\\d+)?)px`))
  return m ? Number(m[1]) : null
}

describe('Dofus row at 320px (DF-09)', () => {
  const narrow = css.match(/@media\(max-width:359px\)\{\.workshop-dofus-row\{([^}]*)\}\}/)
  const tablet = css.match(/@media\(max-width:1023px\)\{([\s\S]*?)\n\}/)

  it('has a narrow-screen rule for the row', () => {
    expect(narrow).not.toBeNull()
  })

  it('fits six 44px slots inside the surface without crossing its padding', () => {
    const rule = narrow![1]
    const gap = px(rule, 'gap') ?? 0
    const bleed = -(px(rule, 'margin-inline') ?? 0)
    const surfacePad = Number(tablet![1].match(/\.workshop-equipment-surface\{padding:\d+px (\d+)px/)![1])
    // 320 viewport - 2 x 16 page padding - 2 x 1 frame border - 2 x surface padding.
    const row = 320 - 32 - 2 - 2 * surfacePad + 2 * bleed
    expect(6 * 44 + 5 * gap).toBeLessThanOrEqual(row)
    expect(bleed).toBeGreaterThanOrEqual(0)
    expect(bleed).toBeLessThan(surfacePad)
  })

  it('keeps the 360px+ row untouched', () => {
    expect(tablet![1]).toContain('.workshop-dofus-row{gap:6px}')
  })
})
