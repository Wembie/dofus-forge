// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import i18n from '@/test/i18n.ts'
import { CLASS_DATA } from '@/features/class-picker/classData.ts'
import { HomeGuide } from './HomeGuide.tsx'

afterEach(cleanup)

describe('home reading copy', () => {
  it('links every class guide, the sets and the guides, and marks up the FAQ once', () => {
    const { container } = render(<MemoryRouter><HomeGuide /></MemoryRouter>)
    const prefix = i18n.language.startsWith('en') ? '' : `/${i18n.language.slice(0, 2)}`
    const hrefs = [...container.querySelectorAll('a')].map(a => a.getAttribute('href'))
    for (const c of CLASS_DATA) expect(hrefs).toContain(`${prefix}/classes/${c.id}`)
    for (const path of ['/sets', '/forge-guide', '/damage-guide', '/how-to-use', '/explore', '/about']) expect(hrefs).toContain(`${prefix}${path}`)
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(5)
    const blocks = [...container.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent ?? ''))
    expect(blocks).toHaveLength(1)
    expect(blocks[0]['@type']).toBe('FAQPage')
    expect(blocks[0].mainEntity).toHaveLength(5)
  })
})
