import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { inflateSync } from 'node:zlib'
import decode, { init } from '@jsquash/webp/decode.js'
import { coverResize, encodePng, webpToPngDataUri } from '../webp.ts'

const root = join(__dirname, '..', '..', '..')

describe('coverResize', () => {
  it('averages every source pixel a target pixel spans', () => {
    // 2x2 -> 1x1: the mean of the four pixels.
    const src = { width: 2, height: 2, data: new Uint8Array([0, 0, 0, 255, 100, 0, 0, 255, 0, 200, 0, 255, 0, 0, 40, 255]) }
    expect([...coverResize(src, 1, 1).data]).toEqual([25, 50, 10, 255])
  })

  it('crops the middle when the shapes differ, like object-fit: cover', () => {
    // 3x1 strip (red, green, blue) into a 1x1 square: only the middle pixel.
    const src = { width: 3, height: 1, data: new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255]) }
    expect([...coverResize(src, 1, 1).data]).toEqual([0, 255, 0, 255])
  })
})

describe('encodePng', () => {
  it('writes a valid RGBA PNG whose pixels inflate back unchanged', async () => {
    const img = { width: 2, height: 1, data: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]) }
    const png = Buffer.from(await encodePng(img))
    expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
    expect(png.subarray(12, 16).toString()).toBe('IHDR')
    expect([png.readUInt32BE(16), png.readUInt32BE(20), png[24], png[25]]).toEqual([2, 1, 8, 6])
    const idatLen = png.readUInt32BE(33)
    expect(png.subarray(37, 41).toString()).toBe('IDAT')
    expect([...inflateSync(png.subarray(41, 41 + idatLen))]).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])
    expect(png.subarray(png.length - 8, png.length - 4).toString()).toBe('IEND')
  })
})

describe('webpToPngDataUri', () => {
  it('turns a real profile banner into a PNG of the requested size', async () => {
    await (init as unknown as (m: WebAssembly.Module) => Promise<void>)(await WebAssembly.compile(readFileSync(join(root, 'node_modules/@jsquash/webp/codec/dec/webp_dec.wasm'))))
    const file = readFileSync(join(root, 'public/banners/locations/v1/astrub.webp'))
    const uri = await webpToPngDataUri(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, 300, 70, b => decode(b))
    expect(uri.startsWith('data:image/png;base64,')).toBe(true)
    const png = Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64')
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([300, 70])
  })
})
