// resvg (the card rasterizer) decodes PNG, JPEG and GIF but not WebP, and
// profile avatars and banners only exist as WebP (public/avatars,
// public/banners: ~40 MB, too much to keep a PNG copy of each). A profile
// card decodes them here instead, shrinks them to the size the card draws
// them at, and hands satori a small PNG.

export type Rgba = { data: Uint8ClampedArray | Uint8Array; width: number; height: number }
export type WebpDecoder = (buf: ArrayBuffer) => Promise<Rgba>

/**
 * Scales `src` to cover `width` x `height` (center crop, like CSS
 * object-fit: cover), averaging every source pixel a target pixel spans so a
 * 1920 px banner shrinks without aliasing.
 */
export function coverResize(src: Rgba, width: number, height: number): Rgba {
  const scale = Math.max(width / src.width, height / src.height)
  const cropW = width / scale
  const cropH = height / scale
  const x0 = (src.width - cropW) / 2
  const y0 = (src.height - cropH) / 2
  const out = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    const sy0 = Math.floor(y0 + y / scale)
    const sy1 = Math.max(sy0 + 1, Math.min(src.height, Math.floor(y0 + (y + 1) / scale)))
    for (let x = 0; x < width; x++) {
      const sx0 = Math.floor(x0 + x / scale)
      const sx1 = Math.max(sx0 + 1, Math.min(src.width, Math.floor(x0 + (x + 1) / scale)))
      let r = 0, g = 0, b = 0, a = 0, n = 0
      for (let sy = sy0; sy < sy1; sy++) {
        let i = (sy * src.width + sx0) * 4
        for (let sx = sx0; sx < sx1; sx++, i += 4) {
          r += src.data[i]; g += src.data[i + 1]; b += src.data[i + 2]; a += src.data[i + 3]; n++
        }
      }
      const o = (y * width + x) * 4
      out[o] = Math.round(r / n); out[o + 1] = Math.round(g / n); out[o + 2] = Math.round(b / n); out[o + 3] = Math.round(a / n)
    }
  }
  return { data: out, width, height }
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + body.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, body.length)
  out.set(new TextEncoder().encode(type), 4)
  out.set(body, 8)
  view.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)))
  return out
}

/** A plain RGBA PNG (no filtering; "deflate" in CompressionStream is the zlib stream PNG wants). */
export async function encodePng(img: Rgba): Promise<Uint8Array> {
  const { width, height } = img
  const raw = new Uint8Array((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) {
    raw.set(img.data.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1)
  }
  const zipped = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer())
  const ihdr = new Uint8Array(13)
  const view = new DataView(ihdr.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  ihdr.set([8, 6, 0, 0, 0], 8) // 8-bit RGBA, deflate, no filter, no interlace
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zipped), chunk('IEND', new Uint8Array())]
  const png = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { png.set(p, at); at += p.length }
  return png
}

export function toBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/** A WebP file as a PNG data URI of exactly width x height (cover crop). */
export async function webpToPngDataUri(buf: ArrayBuffer, width: number, height: number, decode: WebpDecoder): Promise<string> {
  const png = await encodePng(coverResize(await decode(buf), width, height))
  return `data:image/png;base64,${toBase64(png)}`
}
