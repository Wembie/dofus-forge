import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(__dirname, '..', '..', '..')
const css = readFileSync(join(root, 'ui', 'shell.css'), 'utf8')
const builder = readFileSync(join(root, 'pages', 'BuilderPage.tsx'), 'utf8')

const blocksFor = (selector: string) => {
  const out: { media: string | null; body: string }[] = []
  const re = new RegExp(`${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`, 'g')
  for (const m of css.matchAll(re)) {
    const before = css.slice(0, m.index)
    const open = before.lastIndexOf('@media')
    const media = open >= 0 && before.slice(open).split('{').length - before.slice(open).split('}').length === 1
      ? before.slice(open, before.indexOf('{', open)).trim()
      : null
    out.push({ media, body: m[1] })
  }
  return out
}

describe('workshop pair on ultrawide screens (DF-14)', () => {
  const blocks = blocksFor('.workshop-desktop')

  it('marks the desktop equipment + stats grid', () => {
    expect(builder).toMatch(/className="workshop-desktop hidden lg:grid/)
  })

  it('caps and centers the pair only inside a wide media query', () => {
    expect(blocks).toHaveLength(1)
    const [{ media, body }] = blocks
    const minWidth = Number(media?.match(/min-width:\s*(\d+)px/)?.[1])
    expect(minWidth).toBeGreaterThan(1440)
    const cap = Number(body.match(/max-width:\s*(\d+)px/)?.[1])
    expect(cap).toBeGreaterThanOrEqual(1600)
    expect(cap).toBeLessThanOrEqual(1800)
    expect(body).toMatch(/margin-inline:\s*auto/)
  })

  it('leaves 1440 px untouched: the cap exceeds its content width', () => {
    const cap = Number(blocks[0].body.match(/max-width:\s*(\d+)px/)?.[1])
    // 1440 viewport minus the 2 x 16 px page padding.
    expect(cap).toBeGreaterThan(1440 - 32)
  })

  it('lines the heading, tools and notices up with the capped pair', () => {
    const wide = css.slice(css.indexOf('.workshop-desktop {'))
    const block = wide.slice(0, wide.indexOf('/* Workshop stats panel. */'))
    for (const sel of ['.workshop-bar', '.workshop-tools']) expect(block).toContain(`html ${sel}`)
    for (const sel of ['.workshop-resume', '.recbuild']) expect(block).toContain(`html ${sel}`)
    expect(block).toMatch(/padding-inline:\s*max\(28px,\s*calc\(\(100% - 1720px\) \/ 2\)\)/)
    expect(block).toMatch(/margin-inline:\s*max\(28px,\s*calc\(\(100% - 1720px\) \/ 2\)\)/)
  })
})
