// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useBuildStore } from '../buildStore.ts'
import { useHistoryStore } from '../historyStore.ts'
import { useHistory } from '../useHistory.ts'

function Planner({ dialog }: { dialog?: string }) {
  useHistory()
  return <div role="dialog" className={dialog}><button type="button">tag</button></div>
}
const level = () => useBuildStore.getState().level
const press = (key: string, shiftKey = false) => fireEvent.keyDown(screen.getByRole('button'), { key, ctrlKey: true, shiftKey })

function start(dialog?: string) {
  render(<Planner dialog={dialog} />)
  useBuildStore.getState().setClass('iop')
  useBuildStore.getState().setLevel(150)
}

beforeEach(() => {
  useBuildStore.getState().reset()
  useHistoryStore.getState().clear()
})
afterEach(cleanup)

describe('undo and redo keys', () => {
  it('Ctrl+Shift+Z redoes, with the capital letter browsers report', () => {
    start()
    press('z')
    expect(level()).toBe(200)
    press('Z', true)
    expect(level()).toBe(150)
  })

  it('Ctrl+Z and Ctrl+Y work with Caps Lock on', () => {
    start()
    press('Z')
    expect(level()).toBe(200)
    press('Y')
    expect(level()).toBe(150)
  })

  it.each(['fg-dialog', 'publish-dialog', 'share-panel'])('leave the build alone behind .%s', dialog => {
    start(dialog)
    press('z')
    expect(level()).toBe(150)
  })

  it('keep working in the magesmithy window', () => {
    start('runes-dialog')
    press('z')
    expect(level()).toBe(200)
  })
})
