import { describe, expect, it } from 'vitest'
import { normalizeSearch } from '../normalize.ts'

describe('normalizeSearch', () => {
  it('drops accents and case', () => {
    expect(normalizeSearch('Ámbar')).toBe('ambar')
  })

  it('spells out French ligatures', () => {
    expect(normalizeSearch('Chalœil')).toBe('chaloeil')
    expect(normalizeSearch('ŒIL Æther')).toBe('oeil aether')
  })

  it('ignores spaces around the text and repeated ones inside', () => {
    expect(normalizeSearch(' dofus   turquesa ')).toBe('dofus turquesa')
  })
})
