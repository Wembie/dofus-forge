import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, posix } from 'node:path'

// Both sides of the bench read orders built by the PR's TypeScript, so a
// change there is compared with itself: its comment must not look like proof.
const ROOT = join(__dirname, '..', '..')
const workflow = readFileSync(join(ROOT, '.github', 'workflows', 'forge-bench.yml'), 'utf8').replaceAll('\r\n', '\n')
const script = /<<'NODE'\n([\s\S]*?)\n\s*NODE\n/.exec(workflow)![1]

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'df-bench-comment-'))
  writeFileSync(join(dir, 'comment.mjs'), `globalThis.fetch = async (url, init) => {
    if (init.method === 'POST') console.log(JSON.parse(init.body).body)
    return new Response('[]')
  }
${script.replace(/^\s*import .*$/m, '')}`.replace(/^/, "import { existsSync, readFileSync } from 'node:fs'\n"))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const comment = (STATUS: string, TYPESCRIPT: string) => execFileSync(process.execPath, [join(dir, 'comment.mjs')], {
  cwd: dir, encoding: 'utf8', env: { ...process.env, GH_TOKEN: 'x', GITHUB_REPOSITORY: 'o/r', PR_NUMBER: '1', TIER: 'quick', RUN_URL: 'u', STATUS, TYPESCRIPT },
})

/** The site modules a file loads at run time, followed to the end. */
function loaded(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen
  seen.add(file)
  for (const m of readFileSync(join(ROOT, file), 'utf8').matchAll(/^(?:import|export)\s+(?!type\b)[^;'"]*?from\s+['"]([^'"]+\.ts)['"]/gm)) {
    const target = m[1].startsWith('@/') ? `src/${m[1].slice(2)}` : posix.join(posix.dirname(file), m[1])
    if (existsSync(join(ROOT, target))) loaded(target, seen)
  }
  return seen
}

describe('forge bench comment', () => {
  it('watches every site module the orders are built with', () => {
    const inputs = /ORDER_INPUTS: >-\n((?:\s+src\/\S+\n)+)/.exec(workflow)![1].trim().split(/\s+/)
    const modules = [...loaded('bench/forge/prepare.ts')].filter(f => f.startsWith('src/'))
    expect(modules.length).toBeGreaterThan(20)
    expect(modules.filter(f => !inputs.some(i => f === i || f.startsWith(`${i}/`)))).toEqual([])
    expect(inputs.filter(i => !existsSync(join(ROOT, i)))).toEqual([])
  })

  it('is a plain green only when the engine is all that changed', () => {
    expect(comment('success', 'false')).toContain('## ✅ Forge bench')
    expect(comment('success', 'false')).not.toContain('Not covered')
  })

  it('warns when the TypeScript both sides share changed', () => {
    const body = comment('success', 'true')
    expect(body).toContain('## ⚠️ Forge bench')
    expect(body).toContain('**Not covered:**')
    expect(comment('failure', 'true')).toContain('## ❌ Forge bench')
  })
})
