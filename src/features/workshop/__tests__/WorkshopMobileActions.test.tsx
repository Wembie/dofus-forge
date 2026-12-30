// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Upload } from 'lucide-react'
import '@/test/i18n.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import { WorkshopBar, WorkshopMobileNav, WorkshopTools } from '../WorkshopBar.tsx'

const noop = () => {}
const SHELL_CSS = readFileSync(join(__dirname, '..', '..', '..', 'ui', 'shell.css'), 'utf8').replace(/\r\n/g, '\n')

function renderWorkshop() {
  return render(
    <>
      <WorkshopBar onForge={noop} onCompare={noop} compareActive={false} onPublish={noop} publishLabel="publish_open"
        PublishIcon={Upload} onIdentity={noop} onShare={noop} />
      <WorkshopTools onSelect={noop} compareActive={false} />
      <WorkshopMobileNav view="equipment" onView={noop} onForge={noop} onCompare={noop} compareActive={false} onPublish={noop}
        publishLabel="publish_open" PublishIcon={Upload} canPublish />
    </>,
  )
}

/** Mirrors the stylesheet: below lg every `.in-mobile-nav` control of the heading and the tool strip is display:none. */
function visibleOnMobile(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('button')].filter(b =>
    !(b.classList.contains('in-mobile-nav') && b.closest('.workshop-bar, .workshop-tools')))
}

/** The `@media query` block of shell.css that styles `selector`. */
function mediaBlock(query: string, selector: string): string {
  for (let start = SHELL_CSS.indexOf(`@media ${query} {`); start > -1; start = SHELL_CSS.indexOf(`@media ${query} {`, start + 1)) {
    let depth = 0
    for (let i = SHELL_CSS.indexOf('{', start); i < SHELL_CSS.length; i++) {
      if (SHELL_CSS[i] === '{') depth++
      else if (SHELL_CSS[i] === '}' && --depth === 0) {
        const block = SHELL_CSS.slice(start, i + 1)
        if (block.includes(selector)) return block
        break
      }
    }
  }
  throw new Error(`no ${query} block styles ${selector}`)
}

afterEach(() => { cleanup(); useBuildStore.setState({ selectedClass: null }) })

describe('workshop actions on mobile (DF-04)', () => {
  it('marks the heading Forge, Compare and Publish, and the Compare tool, as bottom-bar actions', () => {
    renderWorkshop()
    const bar = document.querySelector<HTMLElement>('.workshop-bar')!
    const marked = [...bar.querySelectorAll('.in-mobile-nav')].map(b => b.getAttribute('title'))
    expect(marked).toEqual(['optimizer_open', 'compare_mode', 'publish_open'])
    const tools = screen.getByRole('navigation', { name: 'workshop_tools' })
    expect([...tools.querySelectorAll('.in-mobile-nav')].map(b => b.textContent)).toEqual(['tool_compare'])
  })

  it('leaves each action reachable exactly once on mobile, in the bottom bar', () => {
    useBuildStore.setState({ selectedClass: 'iop' as never })
    const { container } = renderWorkshop()
    const visible = visibleOnMobile(container)
    const nav = screen.getByRole('navigation', { name: 'workshop_views' })
    const count = (text: string) => visible.filter(b => b.textContent?.includes(text)).length
    expect(count('workshop_forge_short') + count('optimizer_title')).toBe(1)
    expect(count('compare')).toBe(1)
    expect(count('publish_open')).toBe(1)
    for (const name of ['workshop_forge_short', 'compare', 'publish_open']) {
      expect(within(nav).getByRole('button', { name })).toBeTruthy()
    }
  })

  it('keeps undo, redo and share in the heading on mobile', () => {
    const { container } = renderWorkshop()
    const heading = visibleOnMobile(container).filter(b => b.closest('.workshop-actions'))
    expect(heading.map(b => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['undo', 'redo', 'share'])
  })

  it('keeps every heading action on desktop', () => {
    renderWorkshop()
    const actions = document.querySelector<HTMLElement>('.workshop-actions')!
    expect(within(actions).getAllByRole('button').map(b => b.getAttribute('title'))).toEqual(
      ['undo_title', 'redo_title', 'optimizer_open', 'compare_mode', 'publish_open', 'copy_url_title'])
  })

  it('hides the duplicates only below lg, where the bottom bar shows', () => {
    const mobile = mediaBlock('(max-width: 1023px)', '.in-mobile-nav')
    expect(mobile).toMatch(/\.workshop-bar \.in-mobile-nav,\s*\.workshop-tools \.in-mobile-nav\s*\{\s*display: none;/)
    expect(SHELL_CSS.match(/\.in-mobile-nav/g)).toHaveLength(2)
    expect(SHELL_CSS).toMatch(/@media \(max-width: 1023px\) \{\s*\.workshop-mobile-nav \{[^}]*display: flex;/)
  })

  it('keeps the compact heading actions at least 44px', () => {
    const narrow = mediaBlock('(max-width: 860px)', '.workshop-actions .site-icon')
    const rule = narrow.match(/\.workshop-actions \.site-icon,\s*\.workshop-actions \.workshop-action \{([^}]*)\}/)
    expect(rule?.[1]).toMatch(/width: 44px;/)
    expect(rule?.[1]).toMatch(/height: 44px;/)
  })
})
