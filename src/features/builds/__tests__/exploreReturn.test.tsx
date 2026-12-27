// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import {
  exploreReturnPath, normalizeLevelRange, parseLevel, rememberExploreScroll, rememberExploreSearch, savedExploreScroll,
} from '../exploreReturn.ts'
import { ExploreReturnLink } from '../ExploreReturnLink.tsx'

beforeEach(() => sessionStorage.clear())
afterEach(cleanup)

describe('explore return path', () => {
  it('falls back to bare Explore when nothing was stored', () => {
    expect(exploreReturnPath('es/')).toBe('/es/explore')
    expect(exploreReturnPath('')).toBe('/explore')
  })

  it('returns to the last Explore search, re-serialized', () => {
    rememberExploreSearch('class=iop&page=3&level_min=150')
    expect(exploreReturnPath('fr/')).toBe('/fr/explore?class=iop&page=3&level_min=150')
    rememberExploreSearch('')
    expect(exploreReturnPath('')).toBe('/explore')
  })

  it('keeps only query parameters from a tampered value', () => {
    sessionStorage.setItem('df:explore-search', '#/../admin?x=<b>')
    expect(exploreReturnPath('')).toMatch(/^\/explore\?/)
    expect(exploreReturnPath('')).not.toContain('<')
  })

  it('ExploreReturnLink points at the stored search and marks the return', () => {
    rememberExploreSearch('tag=pvp')
    render(<MemoryRouter><ExploreReturnLink prefix="es/">back</ExploreReturnLink></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'back' }).getAttribute('href')).toBe('/es/explore?tag=pvp')
  })
})

describe('explore scroll memory', () => {
  it('gives the offset back only for the same search', () => {
    rememberExploreScroll('class=iop&page=2', 1234.6)
    expect(savedExploreScroll('class=iop&page=2')).toBe(1235)
    expect(savedExploreScroll('class=iop')).toBeNull()
  })

  it('survives junk in storage', () => {
    sessionStorage.setItem('df:explore-scroll', '{nope')
    expect(savedExploreScroll('')).toBeNull()
  })
})

describe('level bounds', () => {
  it.each([['1', 1], ['200', 200], ['85', 85], ['0', null], ['201', null], ['12.5', null], ['abc', null], ['', null], [null, null]] as const)(
    'parses %s as %s', (value, expected) => expect(parseLevel(value)).toBe(expected))

  it('orders swapped bounds and drops the ones that filter nothing', () => {
    expect(normalizeLevelRange(180, 60)).toEqual({ min: 60, max: 180 })
    expect(normalizeLevelRange(1, 200)).toEqual({ min: null, max: null })
    expect(normalizeLevelRange(null, 100)).toEqual({ min: null, max: 100 })
  })
})
