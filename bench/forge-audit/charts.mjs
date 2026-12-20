// Static SVG convergence charts for the audit report, from analyze.mjs --json
// output. One chart per metric, time on a log axis, one line per label
// (at most three, direct-labeled at the line ends). The gap chart starts
// once half the seeds meet every minimum: before that it covers too few.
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
  parts.push(`<text x="${(L + W - R) / 2}" y="${H - 8}" text-anchor="middle" fill="${MUTED}">segundos desde el clic (escala log.)</text>`)
  parts.push(`<text transform="translate(14 ${(T + H - B) / 2}) rotate(-90)" text-anchor="middle" fill="${MUTED}">${yLabel}</text>`)
  const ends = []
  labels.forEach((label, i) => {
    const cp = data[label]?.atCheckpoint ?? {}
    const pts = Object.entries(cp).map(([ms, c]) => [Number(ms) / 1000, get(c)]).filter(([, v]) => v != null)
    if (!pts.length) return
    parts.push(`<polyline fill="none" stroke="${SERIES[i]}" stroke-width="2" stroke-linejoin="round" points="${pts.map(([s, v]) => `${lx(s).toFixed(1)},${ly(Math.min(v, yMax)).toFixed(1)}`).join(' ')}"/>`)
    for (const [s, v] of pts) parts.push(`<circle cx="${lx(s).toFixed(1)}" cy="${ly(Math.min(v, yMax)).toFixed(1)}" r="4" fill="${SERIES[i]}" stroke="#ffffff" stroke-width="2"/>`)
    const [ls, lv] = pts[pts.length - 1]
    ends.push({ x: W - R + 10, y: ly(Math.min(lv, yMax)) + 4, color: SERIES[i], text: `${names[i]} ${fmt(lv)}` })
  })
  ends.sort((a, b) => a.y - b.y)
  for (let k = 1; k < ends.length; k++) ends[k].y = Math.max(ends[k].y, ends[k - 1].y + 15)
  // Keep the labels above the axis: shift the stack up when it runs past it.
  const over = (ends.at(-1)?.y ?? 0) - (H - B - 4)
  if (over > 0) for (const e of ends) e.y -= over
  for (const e of ends) parts.push(`<circle cx="${e.x + 4}" cy="${e.y - 4}" r="4" fill="${e.color}"/>`, `<text x="${e.x + 12}" y="${e.y}" fill="${TEXT}">${e.text}</text>`)
  parts.push('</svg>')
  writeFileSync(join(values.out, `${values.prefix}-${file}.svg`), parts.join('\n'))
}

chart('valid', 'Semillas con una build que cumple todos los mínimos', '% de semillas', c => c.validShare * 100, 100, v => `${v.toFixed(0)}%`)
chart('competitive', 'Semillas a ≤1 % de la mejor build conocida', '% de semillas', c => c.competitiveShare * 100, 100, v => `${v.toFixed(0)}%`)
const gapMax = Math.max(5, ...labels.flatMap(l => Object.values(data[l]?.atCheckpoint ?? {}).filter(c => c.validShare >= 0.5).map(c => (c.gapMedian ?? 0) * 100)))
chart('gap', 'Distancia mediana a la mejor build conocida', 'distancia (% de su puntuación)', c => c.gapMedian == null || c.validShare < 0.5 ? null : c.gapMedian * 100, Math.ceil(gapMax / 5) * 5, v => `${v.toFixed(1)}%`)
