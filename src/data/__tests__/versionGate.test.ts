import { describe, it, expect } from 'vitest'
import { parseDofusVersion, atLeast, dracoforgeGateOpen, primordialPassiveGateOpen, bellaphoneGateOpen } from '../versionGate.ts'

describe('parseDofusVersion', () => {
  it('parses all four parts', () => {
    expect(parseDofusVersion('3.7.12.12')).toEqual({ major: 3, minor: 7, patch: 12, build: 12 })
  })

  it('defaults missing parts to 0 instead of throwing', () => {
    expect(parseDofusVersion('3.8')).toEqual({ major: 3, minor: 8, patch: 0, build: 0 })
    expect(parseDofusVersion('')).toEqual({ major: 0, minor: 0, patch: 0, build: 0 })
    expect(parseDofusVersion('not-a-version')).toEqual({ major: 0, minor: 0, patch: 0, build: 0 })
  })
})

describe('atLeast', () => {
  it('compares major.minor only, ignoring patch/build', () => {
    expect(atLeast('3.7.12.12', 3, 8)).toBe(false)
    expect(atLeast('3.8.0.0', 3, 8)).toBe(true)
    expect(atLeast('3.8.99.99', 3, 8)).toBe(true)
    expect(atLeast('3.10.0.0', 3, 8)).toBe(true)
    expect(atLeast('4.0.0.0', 3, 8)).toBe(true)
    expect(atLeast('3.9.0.0', 3, 8)).toBe(true)
  })
})

describe('dracoforgeGateOpen', () => {
  it('stays closed before 3.8 and opens at 3.8.0.0 and beyond', () => {
    expect(dracoforgeGateOpen('3.7.12.12')).toBe(false)
    expect(dracoforgeGateOpen('3.8.0.0')).toBe(true)
    expect(dracoforgeGateOpen('3.9.2.4')).toBe(true)
  })
})

describe('primordialPassiveGateOpen', () => {
  it('requires both the item/set catalog and the passives dataset to reach 3.8', () => {
    expect(primordialPassiveGateOpen('3.8.0.0', '3.7.14.18')).toBe(false)
    expect(primordialPassiveGateOpen('3.7.12.12', '3.8.0.0')).toBe(false)
    expect(primordialPassiveGateOpen('3.8.0.0', '3.8.0.0')).toBe(true)
  })
})

describe('bellaphoneGateOpen', () => {
  it('gates on the class catalog version', () => {
    expect(bellaphoneGateOpen('3.7.12.12')).toBe(false)
    expect(bellaphoneGateOpen('3.8.0.0')).toBe(true)
  })
})
