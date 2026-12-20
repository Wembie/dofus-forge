// Static SVG convergence charts for the audit report, from analyze.mjs --json
// output. One chart per metric, time on a log axis, one line per label
// (at most three, direct-labeled at the line ends).
//   node bench/forge-audit/charts.mjs --in summary.json --out docs/forge-audit/img --prefix base [--labels a,b]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

const { values } = parseArgs({ options: { in: { type: 'string' }, out: { type: 'string' }, prefix: { type: 'string', default: 'chart' }, labels: { type: 'string' }, names: { type: 'string' } } })
const data = JSON.parse(readFileSync(values.in, 'utf8')).labels
const labels = values.labels ? values.labels.split(',') : Object.keys(data)
const names = values.names ? values.names.split(',') : labels
const SERIES = ['#257de0', '#f47230', '#00b894']
const TEXT = '#191919', MUTED = '#666666', GRID = '#e6e6e6'
mkdirSync(values.out, { recursive: true })

const W = 640, H = 300, L = 56, R = 150, T = 36, B = 44
const xs = [0.1, 0.25, 0.5, 1, 2, 3, 5, 10, 20, 30, 60]
const lx = s => L + (Math.log10(s) - Math.log10(0.1)) / (Math.log10(60) - Math.log10(0.1)) * (W - L - R)

function chart(file, title, yLabel, get, yMax, fmt) {
  const ly = v => T + (1 - v / yMax) * (H - T - B)
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="system-ui, sans-serif" font-size="12">`,
    `<rect width="${W}" height="${H}" fill="#ffffff"/>`,
    `<text x="${L}" y="18" fill="${TEXT}" font-size="14" font-weight="600">${title}</text>`]
  for (let k = 0; k <= 4; k++) {
    const v = yMax * k / 4, y = ly(v)
    parts.push(`<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="${GRID}"/>`, `<text x="${L - 6}" y="${y + 4}" text-anchor="end" fill="${MUTED}">${fmt(v)}</text>`)
  }
  for (const s of xs) parts.push(`<text x="${lx(s)}" y="${H - B + 16}" text-anchor="middle" fill="${MUTED}">${s}</text>`)
  parts.push(`<text x="${(L + W - R) / 2}" y="${H - 8}" text-anchor="middle" fill="${MUTED}">seconds from the click (log scale)</text>`)
  parts.push(`<text transform="translate(14 ${(T + H - B) / 2}) rotate(-90)" text-anchor="middle" fill="${MUTED}">${yLabel}</text>`)
  labels.forEach((label, i) => {
    const cp = data[label]?.atCheckpoint ?? {}
    const pts = Object.entries(cp).map(([ms, c]) => [Number(ms) / 1000, get(c)]).filter(([, v]) => v != null)
    if (!pts.length) return
    parts.push(`<polyline fill="none" stroke="${SERIES[i]}" stroke-width="2" stroke-linejoin="round" points="${pts.map(([s, v]) => `${lx(s).toFixed(1)},${ly(Math.min(v, yMax)).toFixed(1)}`).join(' ')}"/>`)
    for (const [s, v] of pts) parts.push(`<circle cx="${lx(s).toFixed(1)}" cy="${ly(Math.min(v, yMax)).toFixed(1)}" r="4" fill="${SERIES[i]}" stroke="#ffffff" stroke-width="2"/>`)
    const [ls, lv] = pts[pts.length - 1]
    parts.push(`<text x="${lx(ls) + 8}" y="${ly(Math.min(lv, yMax)) + 4 + i * 2}" fill="${TEXT}">${names[i]} ${fmt(lv)}</text>`)
  })
  parts.push('</svg>')
  writeFileSync(join(values.out, `${values.prefix}-${file}.svg`), parts.join('\n'))
}

chart('valid', 'Order seeds with a build meeting every minimum', 'share of order seeds', c => c.validShare * 100, 100, v => `${v.toFixed(0)}%`)
chart('competitive', 'Order seeds within 1% of the best known build', 'share of order seeds', c => c.competitiveShare * 100, 100, v => `${v.toFixed(0)}%`)
const gapMax = Math.max(5, ...labels.flatMap(l => Object.values(data[l]?.atCheckpoint ?? {}).map(c => (c.gapMedian ?? 0) * 100)))
chart('gap', 'Median gap to the best known build', 'gap (% of its score)', c => c.gapMedian == null ? null : c.gapMedian * 100, Math.ceil(gapMax / 5) * 5, v => `${v.toFixed(1)}%`)
