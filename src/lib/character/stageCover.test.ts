// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { coveredByDialog } from './stageCover.ts'

afterEach(() => { document.body.innerHTML = '' })

describe('coveredByDialog', () => {
  it('lets the stage draw when no modal window is open', () => {
    document.body.innerHTML = '<canvas></canvas>'
    expect(coveredByDialog(document.querySelector('canvas')!)).toBe(false)
  })

  it('pauses a stage that sits under a modal window', () => {
    document.body.innerHTML = '<main><canvas></canvas></main><div role="dialog" aria-modal="true"></div>'
    expect(coveredByDialog(document.querySelector('canvas')!)).toBe(true)
  })

  it('keeps drawing a stage that lives inside the modal window', () => {
    document.body.innerHTML = '<div role="dialog" aria-modal="true"><canvas></canvas></div>'
    expect(coveredByDialog(document.querySelector('canvas')!)).toBe(false)
  })

  it('reads only the window on top when several are open', () => {
    document.body.innerHTML = '<div aria-modal="true"></div><div aria-modal="true"><canvas></canvas></div>'
    expect(coveredByDialog(document.querySelector('canvas')!)).toBe(false)
    document.body.insertAdjacentHTML('beforeend', '<div aria-modal="true"></div>')
    expect(coveredByDialog(document.querySelector('canvas')!)).toBe(true)
  })
})
