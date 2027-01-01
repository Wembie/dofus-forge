// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@/test/i18n.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import type { AppItem } from '@/data/loaders.ts'
import { ResumeDraft } from '@/features/workshop/ResumeDraft.tsx'
import { decodeBuild, encodeBuild, encodeSnapshot } from '../codec.ts'
import { DRAFT_KEY, DRAFT_SAVE_MS, noteOpenedBuild, readDraft, useBuildDraft, writeDraft } from '../buildDraft.ts'

function Harness() {
  const { offer, resume, dismiss } = useBuildDraft()
  return offer ? <ResumeDraft offer={offer} onResume={resume} onDismiss={dismiss} /> : null
}

const build = () => useBuildStore.getState()

function encodedIop(level: number) {
  build().setClass('iop')
  build().setLevel(level)
  const encoded = encodeBuild(build())
  build().reset()
  return encoded
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  window.history.replaceState(null, '', '/')
  build().reset()
  useBuildStore.setState({ _equipment: [{ ankama_id: 1, name: 'x', level: 1, type: 'Hat', slot: 'hat', effects: [], set_id: null, image_url: null }] as AppItem[] })
})
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('build draft', () => {
  it('keeps the build on this device a moment after it changes', () => {
    render(<Harness />)
    act(() => { build().setClass('cra'); build().setLevel(120) })
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull()
    act(() => { vi.advanceTimersByTime(DRAFT_SAVE_MS) })
    expect(readDraft()?.b).toBe(encodeBuild(build()))
  })

  it('offers the saved build on a clean visit and loads it only when asked', () => {
    writeDraft({ b: encodedIop(160), savedAt: Date.now() })
    render(<Harness />)
    expect(screen.getByText('workshop_resume_title')).toBeTruthy()
    expect(build().selectedClass).toBeNull()

    fireEvent.click(screen.getByText('workshop_resume_action'))
    expect(build().selectedClass).toBe('iop')
    expect(build().level).toBe(160)
    expect(screen.queryByText('workshop_resume_title')).toBeNull()
  })

  it('restores the published build it was editing', () => {
    writeDraft({ b: encodedIop(160), edit: 'cloud-7', savedAt: Date.now() })
    render(<Harness />)
    fireEvent.click(screen.getByText('workshop_resume_action'))
    expect(build().linkedBuildId).toBe('cloud-7')
  })

  it.each(['?b=abc', '?set=12', '?forge=1'])('stays away from a visit with %s', search => {
    writeDraft({ b: encodedIop(160), savedAt: Date.now() })
    window.history.replaceState(null, '', `/${search}`)
    render(<Harness />)
    expect(screen.queryByText('workshop_resume_title')).toBeNull()
  })

  it('does not replace the draft with a shared build until that build is changed', () => {
    const own = encodedIop(160)
    writeDraft({ b: own, savedAt: Date.now() })
    build().setClass('sram')
    const shared = encodeBuild(build())
    build().reset()
    window.history.replaceState(null, '', `/?b=${shared}`)
    render(<Harness />)
    act(() => { build().setClass('sram'); vi.advanceTimersByTime(DRAFT_SAVE_MS) })
    expect(readDraft()?.b).toBe(own)

    act(() => { build().setLevel(90); vi.advanceTimersByTime(DRAFT_SAVE_MS) })
    expect(readDraft()?.b).toBe(encodeBuild(build()))
  })

  it('keeps the draft when the build page opens a build whose link is encoded differently', () => {
    const own = encodedIop(160)
    writeDraft({ b: own, savedAt: Date.now() })
    build().setClass('sram')
    build().setLevel(120)
    const snap = decodeBuild(encodeBuild(build()))!
    // Same build, keys in another order (as a snapshot read back from the database).
    const reordered = Object.fromEntries(Object.entries(snap).reverse()) as typeof snap
    const shared = encodeSnapshot(reordered)
    expect(shared).not.toBe(encodeBuild(build()))
    build().reset()
    window.history.replaceState(null, '', `/?b=${shared}`)
    render(<Harness />)
    act(() => { build().applySnapshot(decodeBuild(shared)!); noteOpenedBuild(); vi.advanceTimersByTime(DRAFT_SAVE_MS) })
    expect(readDraft()?.b).toBe(own)

    act(() => { fireEvent.pointerDown(window); build().setLevel(90); vi.advanceTimersByTime(DRAFT_SAVE_MS) })
    expect(readDraft()?.b).toBe(encodeBuild(build()))
  })

  it('emptying the planner forgets the draft', () => {
    render(<Harness />)
    act(() => { build().setClass('cra'); vi.advanceTimersByTime(DRAFT_SAVE_MS) })
    expect(readDraft()).not.toBeNull()
    act(() => { build().reset() })
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull()
  })

  it('dismissing the notice forgets the draft', () => {
    writeDraft({ b: encodedIop(160), savedAt: Date.now() })
    render(<Harness />)
    fireEvent.click(screen.getByLabelText('workshop_resume_dismiss'))
    expect(screen.queryByText('workshop_resume_title')).toBeNull()
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull()
  })

  it('waits for the catalog before resuming', () => {
    useBuildStore.setState({ _equipment: [] })
    writeDraft({ b: encodedIop(160), savedAt: Date.now() })
    render(<Harness />)
    expect((screen.getByText('workshop_resume_action') as HTMLButtonElement).disabled).toBe(true)
  })

  it('ignores a draft older than a month', () => {
    writeDraft({ b: encodedIop(160), savedAt: Date.now() - 31 * 24 * 60 * 60 * 1000 })
    render(<Harness />)
    expect(screen.queryByText('workshop_resume_title')).toBeNull()
  })
})
