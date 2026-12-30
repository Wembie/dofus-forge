// @vitest-environment jsdom
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import '@/test/i18n.ts'
import { DOFUS_CLASSES } from '@/engine/types.ts'
import type { StatBlock } from '@/engine/types.ts'
import type { AppItem } from '@/data/loaders.ts'
import { ExportCard, downloadSheet, type ExportData } from '../ExportCard.tsx'

const toPng = vi.hoisted(() => vi.fn())
vi.mock('html-to-image', () => ({ toPng }))

const sheet = (over: Partial<ExportData> = {}) => render(
  <ExportCard name="Build" classLabel="Iop" classSlug="iop" level={200} gender="male" equipped={{}} stats={{ unknownStats: {} } as StatBlock} {...over} />,
).container.querySelector<HTMLElement>('.export-sheet')!

afterEach(cleanup)

describe('ExportCard', () => {
  it('uses a portrait that exists for every class and gender', () => {
    const missing: string[] = []
    for (const classSlug of DOFUS_CLASSES) for (const gender of ['male', 'female'] as const) {
      const src = sheet({ classSlug, gender }).querySelector('img[src*="data/classes/"]')!.getAttribute('src')!
      if (!existsSync(join(process.cwd(), 'public', src))) missing.push(src)
      cleanup()
    }
    expect(missing).toEqual([])
  })
})

describe('downloadSheet', () => {
  const ICON = '/img/item/1-128.png'
  const hat = { ankama_id: 1, name: 'Hat', image_url: ICON } as AppItem
  const icon = (node: HTMLElement) => node.querySelector('img[width="30"]') as HTMLImageElement
  let down: (url: string) => boolean
  let saved: string[]

  beforeEach(() => {
    down = () => false
    saved = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (down(url)) return new Response('', { status: 404 })
      return new Response('png', { status: 200 })
    }))
    Object.defineProperty(document, 'fonts', { value: { ready: Promise.resolve() }, configurable: true })
    HTMLImageElement.prototype.decode = async () => {}
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { saved.push(this.download) })
    // html-to-image remembers a picture it could not fetch and never asks again.
    const failed = new Set<string>()
    toPng.mockReset().mockImplementation(async (node: HTMLElement, options: { onImageErrorHandler?: unknown }) => {
      for (const { src } of node.querySelectorAll('img')) {
        if (src.startsWith('data:')) continue
        if (down(src)) failed.add(src)
        if (failed.has(src) && !options.onImageErrorHandler) throw new Error(`no ${src}`)
      }
      return `data:image/png;base64,${failed.size}`
    })
  })
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('leaves a missing icon blank, and asks for it again the next time', async () => {
    const node = sheet({ equipped: { hat } })
    const drawn: string[] = []
    const draw = toPng.getMockImplementation()!
    toPng.mockImplementation((n: HTMLElement, options: object) => { drawn.push(icon(n).src); return draw(n, options) })
    down = url => url.endsWith(ICON)
    await downloadSheet(node, 'a.png')
    down = () => false
    expect(icon(node).getAttribute('src')).toContain(ICON)
    await downloadSheet(node, 'b.png')
    expect(saved).toEqual(['a.png', 'b.png'])
    expect(drawn[0]).toMatch(/^data:image\/gif/)
    expect(drawn[1]).toContain(ICON)
    expect(await toPng.mock.results[1].value).toBe('data:image/png;base64,0')
  })

  it('fails when no picture can be loaded, without trying to draw them', async () => {
    down = () => true
    await expect(downloadSheet(sheet({ equipped: { hat } }), 'a.png')).rejects.toThrow()
    expect(toPng).not.toHaveBeenCalled()
    expect(saved).toEqual([])
  })
})
