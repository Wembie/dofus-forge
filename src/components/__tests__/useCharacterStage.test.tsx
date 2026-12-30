// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useEffect } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@/test/i18n.ts'
import type { BuildSnapshot } from '@/store/buildStore.ts'
import type { AppItem, AppSet } from '@/data/loaders.ts'
import { ALL_SLOTS, useBuildStore } from '@/store/buildStore.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { setCharacterMode } from '@/lib/motionSettings.ts'

const gone = vi.hoisted(() => () => { throw new Error('Failed to fetch dynamically imported module') })
vi.mock('@/components/CharacterStage.tsx', gone)
vi.mock('@/features/equipment/ItemCatalog.tsx', gone)
vi.mock('@/features/equipment/SetsCatalog.tsx', gone)

import { BuildCharacterView } from '@/features/builds/BuildCharacterView.tsx'
import { EquipmentGrid } from '@/features/equipment/EquipmentGrid.tsx'
import { SetDetailModal } from '@/features/equipment/SetDetailModal.tsx'
import { useCharacterStage } from '../useCharacterStage.ts'

beforeEach(() => {
  setCharacterMode('3d')
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
})
afterEach(() => {
  cleanup()
  useBuildStore.getState().reset()
  useDataStore.setState({ equipment: null, loading: false })
  vi.unstubAllGlobals()
})

/** A stage that cannot start fails from its own mount effect, before its host's effects run. */
function Broken({ onError }: { onError: () => void }) {
  useEffect(() => { onError() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas data-testid="stage" />
}
let stage: ReturnType<typeof useCharacterStage>
function Host({ identity, broken = false }: { identity?: string; broken?: boolean }) {
  stage = useCharacterStage(identity)
  return stage.show ? (broken ? <Broken onError={stage.fail} /> : <canvas data-testid="stage" />) : <p>portrait</p>
}

describe('useCharacterStage', () => {
  it('keeps the portrait when the stage fails in the same commit it mounts in', () => {
    render(<Host identity="8-male" broken />)
    expect(screen.getByText('portrait')).toBeTruthy()
  })

  it('tries again for another character, and after switching 2D and 3D in Settings', () => {
    const { rerender } = render(<Host identity="8-male" />)
    act(() => stage.fail())
    expect(stage.show).toBe(false)
    rerender(<Host identity="8-female" />)
    expect(stage.show).toBe(true)
    act(() => stage.fail())
    act(() => setCharacterMode('2d'))
    expect(stage.show).toBe(false)
    act(() => setCharacterMode('3d'))
    expect(stage.show).toBe(true)
  })
})

describe('a character or window whose code cannot load', () => {
  it('leaves the build page with the portrait', async () => {
    const snapshot = { v: 1, c: 'iop', l: 200, a: [0, 0, 0, 0, 0, 0], s: 0, e: Array(ALL_SLOTS.length).fill(null) } as BuildSnapshot
    render(<BuildCharacterView snapshot={snapshot} equipment={[]} portrait="/p.png" classLabel="Iop" level={200} stage={{ breed: 8, gender: 'female' }} />)
    await act(async () => { await vi.dynamicImportSettled(); await new Promise(r => setTimeout(r, 0)) })
    expect(screen.getByAltText('Iop').getAttribute('src')).toBe('/p.png')
    expect(screen.getByText('build_gear')).toBeTruthy()
  })

  it('says so when the set window cannot load, and closes', async () => {
    const onClose = vi.fn()
    render(<SetDetailModal set={{ ankama_id: 1 } as AppSet} onClose={onClose} />)
    expect(await screen.findByText('chunk_error_title')).toBeTruthy()
    fireEvent.click(screen.getByLabelText('dismiss'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('leaves the workshop with the portrait and an honest animation label', async () => {
    useDataStore.setState({ equipment: [] as AppItem[], loading: false })
    useBuildStore.setState({ selectedClass: 'iop' })
    const { container } = render(<EquipmentGrid />)
    await vi.waitFor(() => expect(container.querySelector('.workshop-portrait')).toBeTruthy())
    expect(container.querySelector('.workshop-stage-state')?.textContent).toBe('workshop_animation_off')
    fireEvent.click(container.querySelector('.workshop-slot')!)
    expect(await screen.findByText('chunk_error_title')).toBeTruthy()
    expect(container.querySelector('.workshop-slot')).toBeTruthy()
  })
})
