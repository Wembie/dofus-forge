// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@/test/i18n.ts'

vi.mock('../../data/classes.generated.ts', async importOriginal => {
  const original = await importOriginal<typeof import('../../data/classes.generated.ts')>()
  return { ...original, GAME_CLASSES: [...original.GAME_CLASSES, { id: 'future-class', name: 'Future Class', breed: Math.max(...original.GAME_CLASSES.map(row => row.breed)) + 1 }] }
})

import { CLASS_DATA } from './classData.ts'
import { DOFUS_CLASSES } from '../../engine/types.ts'
import { useBuildStore } from '../../store/buildStore.ts'
import { buildSnapshotFromState, decodeBuild, encodeBuild } from '../share/codec.ts'
import { ClassGrid } from './ClassPicker.tsx'
import { AVATAR_HEAD_SLOTS, CLASS_AVATARS } from '../account/classAvatars.ts'

afterEach(() => { cleanup(); useBuildStore.getState().reset() })
describe('a new official class in the generated catalog', () => {
  it('appears in the picker and survives snapshots, links and restore', () => {
    render(<ClassGrid />)
    fireEvent.click(screen.getByRole('radio', { name: 'Future Class' }))
    expect(DOFUS_CLASSES).toContain('future-class')
    expect(useBuildStore.getState().selectedClass).toBe('future-class')
    const snapshot = buildSnapshotFromState(useBuildStore.getState())
    expect(decodeBuild(encodeBuild(useBuildStore.getState()))?.c).toBe('future-class')
    useBuildStore.getState().reset()
    useBuildStore.getState().applySnapshot(snapshot)
    expect(useBuildStore.getState().selectedClass).toBe('future-class')
  })
  it('uses both official heads without inventing curated profile portraits', () => {
    const info = CLASS_DATA.find(row => String(row.id) === 'future-class')!
    expect(info.imageUrl).toBe('/data/classes/future-class.png')
    expect(info.imageFUrl).toBe('/data/classes/future-class-f.png')
    expect(info.profileAvatars).toBe(false)
    expect(CLASS_AVATARS.some(row => String(row.classId) === 'future-class')).toBe(false)
    expect(CLASS_DATA.find(row => row.breed === 8)?.imageUrl).toBe('/data/classes/iop.webp')
  })
  it('continues rejecting snapshot classes absent from the generated catalog', () => {
    const snapshot = buildSnapshotFromState(useBuildStore.getState())
    useBuildStore.getState().applySnapshot({ ...snapshot, c: 'not-a-real-class' })
    expect(useBuildStore.getState().selectedClass).toBeNull()
  })
  it('offers all supported Bellaphone profile heads while keeping official class-picker art', () => {
    const info = CLASS_DATA.find(row => row.id === 'bellaphone')!
    expect(info).toMatchObject({ breed: 21, profileAvatars: true, imageUrl: '/data/classes/bellaphone.png', imageFUrl: '/data/classes/bellaphone-f.png' })
    const portraits = CLASS_AVATARS.filter(row => row.classId === 'bellaphone')
    expect(portraits).toHaveLength(AVATAR_HEAD_SLOTS.length * 2)
    expect(portraits.filter(row => row.headSlot === 8).every(row => row.isNew)).toBe(true)
    expect(portraits.filter(row => row.headSlot === 1).every(row => !row.isNew)).toBe(true)
  })
})
