import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(__dirname, '..', '..', '..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const imgs = (src: string) => [...src.matchAll(/<img\b[^>]*>/g)].map(m => m[0])

describe('prerendered content pages: loading budget', () => {
  // React 19 preloads every eager <img> from the prerendered HTML into <head>,
  // ahead of the CSS and fonts: only the hero images may stay eager.
  it('lazy-loads every image but the hero, with intrinsic size', () => {
    const eager = new Set([
      '<img src={classInfo.imageUrl} alt="" width={72} height={72} />',
      '<img src={it.image_url} alt={it.name} width={50} height={50} decoding="async" />',
    ])
    for (const file of ['src/pages/ClassGuidePage.tsx', 'src/pages/SetPage.tsx', 'src/features/set-guide/SetGuideUI.tsx']) {
      for (const tag of imgs(read(file))) {
        expect(tag, file).toMatch(/width=\{\d+\} height=\{\d+\}/)
        if (!eager.has(tag)) expect(tag, file).toContain('loading="lazy"')
      }
    }
  })

  it('preloads Alegreya only on the routes whose h1 uses it', () => {
    for (const file of ['src/pages/ClassGuidePage.tsx', 'src/pages/SetPage.tsx', 'src/pages/StreaksGuidePage.tsx']) {
      expect(read(file), file).toMatch(/export const links[\s\S]*?Alegreya-v04\.woff2/)
    }
    expect(read('src/root.tsx')).not.toContain('Alegreya-v04.woff2')
  })

  it('gives each web font a metric-matched local fallback', () => {
    const design = read('src/ui/design-v04.css')
    expect(design).toMatch(/font-family:'Alegreya Fallback';src:local\('Georgia'\);size-adjust/)
    expect(design).toMatch(/font-family:'Source Sans 3 Fallback';src:local\('Arial'\);size-adjust/)
    expect(design).toContain("html body{font-family:'Source Sans 3','Source Sans 3 Fallback'")
    for (const file of ['src/features/reading/reading.css', 'src/features/set-guide/set-pages.css']) {
      const css = read(file)
      expect(css, file).not.toMatch(/Alegreya;/)
      expect(css, file).not.toMatch(/"Source Sans 3";/)
    }
    expect(read('src/index.css')).not.toContain('Inter')
  })

  it('skips layout of off-screen reading sections but keeps anchor offsets', () => {
    const css = read('src/features/reading/reading.css')
    expect(css).toMatch(/\.rd-study:not\(\.rd-class\) \.rd-section:not\(:first-child\) \{\s*content-visibility: auto;\s*contain-intrinsic-size: auto 800px;/)
    expect(css).toMatch(/\.rd-section \{\s*scroll-margin-top: 80px;/)
  })
})
