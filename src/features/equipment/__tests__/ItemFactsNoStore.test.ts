import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// ItemFacts renders on the prerendered set pages: importing the build store
// there would ship the store and the stat engine with every set page.
const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8')

describe('ItemFacts bundle boundary', () => {
  it('does not import the build store', () => {
    const src = read('ItemFacts.tsx')
    expect(src).not.toMatch(/from '@\/store\//)
    expect(src).not.toMatch(/useBuildStore/)
  })

  it('keeps the store-backed ImpactDeltas in its own module', () => {
    expect(read('ImpactDeltas.tsx')).toMatch(/export function ImpactDeltas/)
    expect(read('ItemFacts.tsx')).not.toMatch(/ImpactDeltas/)
  })
})
