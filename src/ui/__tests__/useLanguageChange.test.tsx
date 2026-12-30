// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import '@/test/i18n.ts'
import { useLanguageChange } from '../LanguageSwitcher.tsx'

let change: (code: string) => void = () => {}
let seen = ''
function Probe() {
  const [, c] = useLanguageChange()
  const loc = useLocation()
  change = c
  seen = loc.pathname + loc.search
  return null
}

afterEach(() => { cleanup(); window.history.replaceState(null, '', '/') })

describe('useLanguageChange', () => {
  it('keeps the build the planner just wrote to the address bar, before the router hears of it', () => {
    render(<MemoryRouter initialEntries={['/?b=old']}><Routes><Route path="*" element={<Probe />} /></Routes></MemoryRouter>)
    // The planner writes the address bar right away and the router later.
    window.history.replaceState(null, '', '/?b=new')
    act(() => change('fr'))
    expect(seen).toBe('/fr?b=new')
  })
})
