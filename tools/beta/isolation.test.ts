import { readFileSync, readdirSync } from 'node:fs'
import { resolve, dirname, relative } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { bellaphoneGateOpen, dracoforgeGateOpen, primordialPassiveGateOpen } from '../../src/data/versionGate.ts'

const root = process.cwd()
const read = (file: string) => readFileSync(resolve(root, file), 'utf8')

describe('production and beta boundaries', () => {
  it('keeps every production source dependency outside the beta directory', () => {
    const leaks: string[] = []
    for (const file of readdirSync(resolve(root, 'src'), { recursive: true }).map(String).filter(p => /\.(tsx?|jsx?)$/.test(p))) {
      const name = resolve(root, 'src', file)
      const source = ts.createSourceFile(name, readFileSync(name, 'utf8'), ts.ScriptTarget.Latest, true)
      const inspect = (node: ts.Node) => {
        let value: ts.Expression | undefined
        if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) value = node.moduleSpecifier
        if ((ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) || (ts.isNewExpression(node) && node.expression.getText(source) === 'URL')) value = node.arguments?.[0]
        if (value && ts.isStringLiteral(value)) {
          const specifier = value.text
          const target = specifier.startsWith('@/') ? resolve(root, 'src', specifier.slice(2)) : specifier.startsWith('.') ? resolve(dirname(name), specifier) : null
          if (target && relative(root, target).replaceAll('\\', '/').startsWith('tools/beta/')) leaks.push(`${file}: ${specifier}`)
        }
        ts.forEachChild(node, inspect)
      }
      inspect(source)
    }
    expect(leaks).toEqual([])
    expect(read('vite.config.ts')).not.toContain('tools/beta')
    expect(read('react-router.config.ts')).not.toContain('tools/beta')
  }, 30_000)

  it('compiles the experimental native crate only through the beta build command', () => {
    expect(read('scripts/build-beta.ts')).toContain("resolve(root, 'tools/beta/rust-optimizer')")
    expect(read('scripts/build-beta.ts')).toContain("resolve(root, 'tools/beta/data/wasm')")
    const production = read('rust-optimizer/src/forge.rs') + read('rust-optimizer/src/optimizer_types.rs') + read('rust-optimizer/src/lib.rs')
    // identity_id/forge_runes/forge_pro_runes/forge_locked/stat_caps/dofus_id
    // (step 3a), the caps/primordial-set fusion — SetGrant/eval_caps/
    // item_stat_caps (step 3b) — and the Dracorunas-specific identity_id
    // equality/required_identity/variant_values fusion (step 3c) are now all
    // in production too: still inert, since nothing sends these wire fields
    // until the version gate opens (TS side — src/features/optimizer/
    // dracoCatalog.ts builds them, gated on dracoforgeGateOpen()).
    for (const extension of ['tools/beta']) expect(production).not.toContain(extension)
    expect(read('tools/beta/rust-optimizer/src/optimizer_types.rs')).toContain('stat_caps')
    expect(read('tools/beta/rust-optimizer/src/optimizer_types.rs')).toContain('forge_pro_runes')
  })

  it('keeps production state and forge presentation free of beta extension hooks', () => {
    expect(read('src/store/buildStore.ts')).not.toContain('createBuildStore')
    expect(read('src/features/optimizer/useForge.ts')).toContain("new Worker(new URL('../../workers/optimizer.worker.ts', import.meta.url)")
    for (const file of ['src/features/optimizer/useForge.ts', 'src/features/optimizer/OptimizerModal.tsx']) expect(read(file)).not.toContain('forgeRuntime')
    expect(read('tools/beta/main.tsx')).toContain("import('./forge/OptimizerModal.tsx')")
    expect(read('tools/beta/BellaphonePanel.tsx')).toContain("from './SpellsPanel.tsx'")
  })
})

// Dofus 3.8 went live on 2026-12-08 (data 3.8.2.5). The beta mechanics now run
// in production behind one gate; these pin where it opens and that it stays open.
describe('Dofus 3.8 version gate', () => {
  const gates = { dracoforge: dracoforgeGateOpen, bellaphone: bellaphoneGateOpen, primordialPassive: (v: string) => primordialPassiveGateOpen(v, v) }

  it('opens exactly at 3.8.0.0', () => {
    for (const [name, open] of Object.entries(gates)) {
      expect(open('3.7.99.99'), name).toBe(false)
      expect(open('3.8.0.0'), name).toBe(true)
    }
  })

  it('stays open for every later patch, minor and major', () => {
    for (const [name, open] of Object.entries(gates)) {
      for (const version of ['3.8.0.1', '3.8.2.5', '3.8.10.0', '3.9.0.0', '3.10.0.0', '4.0.0.0']) expect(open(version), `${name} ${version}`).toBe(true)
    }
  })

  it('is open with the game data the site ships', () => {
    const shipped = JSON.parse(read('public/data/version.json')) as { gameVersion: string }
    expect(dracoforgeGateOpen(shipped.gameVersion)).toBe(true)
    expect(dracoforgeGateOpen()).toBe(true)
    expect(primordialPassiveGateOpen()).toBe(true)
    expect(bellaphoneGateOpen()).toBe(true)
  })
})
