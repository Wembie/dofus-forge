// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import '@/test/i18n.ts'

vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))

const { ForgeGuidePage } = await import('../ForgeGuidePage.tsx')
const { OTHER_TOOLS } = await import('../otherTools.ts')

afterEach(cleanup)

const ROOT = join(__dirname, '..', '..', '..')
const locale = (lang: string) => JSON.parse(readFileSync(join(ROOT, 'public', 'locales', lang, 'translation.json'), 'utf8')) as Record<string, string>

function renderGuide() {
  return render(<MemoryRouter><ForgeGuidePage /></MemoryRouter>)
}

describe('ForgeGuidePage', () => {
  it('every text it shows exists, non-empty, in all four languages', () => {
    const { container } = renderGuide()
    // Each t() call renders its own text node (the test i18n shows keys).
    const used = new Set<string>()
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent!.trim()
      if (text.startsWith('forgeguide_')) used.add(text)
    }
    expect(used.size).toBeGreaterThan(80)
    for (const lang of ['es', 'en', 'fr', 'pt']) {
      const json = locale(lang)
      const missing = [...used].filter(k => !json[k]?.trim())
      expect(missing, lang).toEqual([])
    }
  })

  it('has one h1, a heading and an anchor per section, and links that open the forge', () => {
    renderGuide()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const sections = screen.getAllByRole('heading', { level: 2 })
    expect(sections).toHaveLength(12)
    const toc = screen.getByRole('navigation', { name: 'forgeguide_toc' })
    for (const a of toc.querySelectorAll('a')) {
      expect(document.getElementById(a.getAttribute('href')!.slice(1))).not.toBeNull()
    }
    const open = screen.getAllByRole('link', { name: /forgeguide_cta_open/ })
    expect(open.length).toBe(2)
    for (const a of open) expect(a.getAttribute('href')).toMatch(/\?forge=1$/)
  })

  it('explains how to compare fairly in three steps before the tools', () => {
    renderGuide()
    const steps = screen.getByRole('list', { name: 'forgeguide_compare_how_title' })
    expect([...steps.querySelectorAll('li')].map(li => li.textContent)).toEqual(
      [1, 2, 3].map(n => `forgeguide_compare_how_${n}_titleforgeguide_compare_how_${n}_body`),
    )
    const tools = screen.getByRole('list', { name: 'forgeguide_compare_label' })
    expect(steps.compareDocumentPosition(tools) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('lists the other optimizers as safe external links, each with its own icon or its initial and its domain', () => {
    renderGuide()
    const group = screen.getByRole('list', { name: 'forgeguide_compare_label' })
    const links = [...group.querySelectorAll('a')]
    expect(links.map(a => a.getAttribute('href'))).toEqual(OTHER_TOOLS.map(t => t.url))
    expect(links.map(a => a.textContent)).toContain('RoxxSolverroxxsolver.comforgeguide_compare_new_tab')
    expect(links.map(a => a.querySelector('small')?.textContent)).toContain('dofustoolkit.net')
    for (const a of links) {
      expect(a.getAttribute('href')).toMatch(/^https:\/\//)
      expect(a.getAttribute('target')).toBe('_blank')
      expect(a.getAttribute('rel')).toBe('noopener noreferrer')
    }
    for (const tool of OTHER_TOOLS) {
      if (!tool.icon) continue
      // Served from our own domain, never hotlinked.
      expect(readFileSync(join(ROOT, 'public', 'brand', 'tools', `${tool.icon}.png`)).subarray(1, 4).toString()).toBe('PNG')
    }
    const icons = group.querySelectorAll('img')
    expect(icons).toHaveLength(OTHER_TOOLS.filter(t => t.icon).length)
    for (const img of icons) {
      expect(img.getAttribute('src')).toMatch(/^\/brand\/tools\//)
      expect(img.getAttribute('alt')).toBe('')
    }
    expect(new Set(OTHER_TOOLS.map(t => t.url)).size).toBe(OTHER_TOOLS.length)
  })

  it('the guide is linked from the footer, the order screen and the prerendered sitemap pages', () => {
    const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
    expect(read('src/components/SiteFooter.tsx')).toContain('forge-guide')
    expect(read('src/features/optimizer/OptimizerModal.tsx')).toContain('forge-guide')
    expect(read('src/features/optimizer/OptimizerModal.tsx')).not.toContain('surfaces.html')
    expect(read('src/routes.ts')).toContain("['forge-guide', ")
    expect(read('react-router.config.ts').split('const NOINDEX_PAGES')[0]).toContain("'forge-guide'")
  })
})

describe('ForgeGuidePage Dracorunes section (Dofus 3.8)', () => {
  it('has its own section with four cards', () => {
    renderGuide()
    const section = document.getElementById('dracorunes')!
    expect(section).not.toBeNull()
    expect(section.querySelectorAll('h3')).toHaveLength(4)
  })

  it('names the six runes and quotes the real labels of the planner and the Forger in every language', () => {
    const word = (name: string) => name.split(' ').find(w => !/^dracorr?un/i.test(w))!.toLowerCase()
    for (const lang of ['es', 'en', 'fr', 'pt']) {
      const json = locale(lang)
      const elemental = json.forgeguide_dracorunes_1_title.toLowerCase()
      for (const k of ['air', 'fire', 'water', 'earth']) expect(elemental, `${lang} ${k}`).toContain(word(json[`beta_draco_${k}`]))
      expect(json.forgeguide_dracorunes_2_title.toLowerCase(), lang).toContain(word(json.beta_draco_ivory))
      expect(json.forgeguide_dracorunes_3_title.toLowerCase(), lang).toContain(word(json.beta_draco_ebony))
      const usage = json.forgeguide_dracorunes_4_body
      for (const label of [json.magesmithy, json.beta_tab_dracorunes, json.fg_dracorunes, json.optimizer_load_build]) expect(usage, `${lang}: ${label}`).toContain(label)
      expect(json.howto_step4_body, lang).toContain(json.beta_tab_dracorunes)
      // 3.8 is live: the Forge option no longer says it turns itself off before launch.
      expect(json.fg_dracorunes_hint, lang).not.toContain('3.8')
    }
  })
})
