import decode, { init } from '@jsquash/webp/decode.js'
import webpDecWasm from '@jsquash/webp/codec/dec/webp_dec.wasm'
import type { WebpDecoder } from './webp.ts'

// Wrangler bundles a .wasm import as a compiled WebAssembly.Module; the
// decoder can't fetch its own .wasm file inside a Worker. Set up once per isolate.
let ready: Promise<void> | undefined

export const decodeWebp: WebpDecoder = async buf => {
  // decode.d.ts only types the options form; the JS also takes a module first.
  ready ??= (init as unknown as (module: WebAssembly.Module) => Promise<void>)(webpDecWasm)
  await ready
  return decode(buf)
}
