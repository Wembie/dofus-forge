// Step 1 of the plan: equips each search's optimum gear and compares the
// Forger's damage for the combo with the benchmark's maximum.
//   npx tsx --tsconfig tsconfig.bench.json bench/sakai/formula.ts
import { comboDamage, comboSpells, loadData, optimumStats, readProblems } from './sakai.ts'

const data = loadData()
const rows = readProblems().map((p, i) => {
  try {
    const ours = comboDamage(comboSpells(p, data), optimumStats(p, data))
    return { n: i + 1, search: `${p.class} ${p.element} ${p.level}${p.dracorunes ? ' draco' : ''}`, optimum: p.optimum, ours: Math.round(ours * 100) / 100, diff: Math.round((ours / p.optimum - 1) * 10000) / 100 }
  } catch (e) {
    return { n: i + 1, search: `${p.class} ${p.element}`, optimum: p.optimum, error: (e as Error).message }
  }
})
console.table(rows)
const ok = rows.filter(r => 'diff' in r) as { diff: number }[]
console.log(`within 0.1%: ${ok.filter(r => Math.abs(r.diff) <= 0.1).length}/${rows.length}, mean |diff| ${(ok.reduce((t, r) => t + Math.abs(r.diff), 0) / ok.length).toFixed(3)}%`)
