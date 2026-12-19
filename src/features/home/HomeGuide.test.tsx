// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import i18n from '@/test/i18n.ts'
import { CLASS_DATA } from '@/features/class-picker/classData.ts'
import { HomeGuide } from './HomeGuide.tsx'

afterEach(cleanup)

describe('home reading copy', () => {
  it('folds the copy by default and still links every class guide, the sets and the guides', () => {
    const { container } = render(<MemoryRouter><HomeGuide /></MemoryRouter>)
    const prefix = i18n.language.startsWith('en') ? '' : `/${i18n.language.slice(0, 2)}`
    const hrefs = [...container.querySelectorAll('a')].map(a => a.getAttribute('href'))
    for (const c of CLASS_DATA) expect(hrefs).toContain(`${prefix}/classes/${c.id}`)
    for (const path of ['/sets', '/forge-guide', '/damage-guide', '/runes', '/how-to-use', '/explore', '/about']) expect(hrefs).toContain(`${prefix}${path}`)
    expect(container.querySelector('details')?.hasAttribute('open')).toBe(false)
    expect(container.querySelectorAll('summary')).toHaveLength(1)
    expect(container.querySelectorAll('h2')).toHaveLength(6)
    const blocks = [...container.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent ?? ''))
    expect(blocks).toHaveLength(1)
    expect(blocks[0]['@type']).toBe('FAQPage')
    expect(blocks[0].mainEntity).toHaveLength(7)
  })
})
