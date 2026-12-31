import { useEffect, useId, useRef, useState, type AnimationEvent, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { Flame } from 'lucide-react'
import type { ForgeRequirement } from './types.ts'
import { OPTIMIZER_STATS } from './statList.ts'
import { statIconUrl } from '@/features/equipment/statDisplay.ts'
import { clampLevel, signed } from './forgeConfig.ts'
import './forgeScene.css'

const META_MAP = new Map(OPTIMIZER_STATS.map(m => [m.key, m]))

const STRIKE_SPARKS = [
  { dx: -28, dy: -26, size: 1.2, trail: 3, extra: false },
  { dx: 24, dy: -33, size: 1.3, trail: 2.5, extra: false },
  { dx: -9, dy: -40, size: 0.9, trail: 0, extra: false },
  { dx: 40, dy: -17, size: 1, trail: 3.5, extra: false },
  { dx: -42, dy: -11, size: 0.9, trail: 2, extra: false },
  { dx: 13, dy: -21, size: 1.4, trail: 0, extra: false },
  { dx: -19, dy: -15, size: 0.7, trail: 0, extra: false },
  { dx: 32, dy: -40, size: 0.8, trail: 0, extra: false },
  { dx: -37, dy: -34, size: 0.8, trail: 0, extra: false },
  { dx: -52, dy: -25, size: 1.1, trail: 3, extra: true },
  { dx: 46, dy: -29, size: 0.9, trail: 3, extra: true },
  { dx: 3, dy: -49, size: 0.8, trail: 0, extra: true },
  { dx: -18, dy: -46, size: 1, trail: 2, extra: true },
]

const FORGE_EMBERS = [
  { x: -7, drift: -8, rise: -43, delay: '0s', size: 0.8 },
  { x: 9, drift: 6, rise: -36, delay: '-0.9s', size: 1 },
  { x: 0, drift: -3, rise: -51, delay: '-1.8s', size: 0.6 },
]

const QUENCH_DROPS = [
  { x: -4, dx: -12, rise: -11, r: 1.2 },
  { x: -1, dx: -6, rise: -17, r: .9 },
  { x: 4, dx: 9, rise: -15, r: 1.1 },
  { x: 7, dx: 16, rise: -8, r: .9 },
]

/** A piece of the build on the anvil, shown coming out of the quench. */
export type ScenePiece = { slot: string; image: string }

const PIECES_PER_ROW = 8
const PIECE_PITCH = 27
/** While the build tempers, a polish runs from piece to piece without a gap. */
const POLISH_STEP_MS = 110
/** Where the pieces come out: the trough's water, in the scene's pixels. */
const TROUGH = { x: 195, y: 104 }

/** Rows of pieces above the anvil, each one flying there from the trough. */
function QuenchedPieces({ pieces }: { pieces: ScenePiece[] }) {
  const rows = Math.ceil(pieces.length / PIECES_PER_ROW)
  const perRow = Math.ceil(pieces.length / rows)
  return (
    <div className="forge-loot" style={{ '--polish-cycle': `${Math.max(8, pieces.length) * POLISH_STEP_MS}ms`, '--polish-step': `${POLISH_STEP_MS}ms` } as CSSProperties}>
      {pieces.map(({ slot, image }, index) => {
        const row = Math.floor(index / perRow)
        const inRow = Math.min(perRow, pieces.length - row * perRow)
        const x = 120 + (index % perRow - (inRow - 1) / 2) * PIECE_PITCH
        const y = rows === 1 ? 28 : 14 + row * PIECE_PITCH
        return (
          <span key={slot} className="forge-loot-piece" style={{ left: `${x / 240 * 100}%`, top: `${y / 140 * 100}%`, '--from-x': `${(TROUGH.x - x) / 240 * 100}cqw`, '--from-y': `${(TROUGH.y - y) / 240 * 100}cqw`, '--loot-order': index } as CSSProperties}>
            {/* Hidden while broken; an icon the bucket lacks retries through the
                Worker (installItemImageFallback) and shows once that loads. */}
            <img src={image} alt="" width={24} height={24} onError={e => { e.currentTarget.parentElement!.style.display = 'none' }} onLoad={e => { e.currentTarget.parentElement!.style.display = '' }} />
          </span>
        )
      })}
    </div>
  )
}

function Bellows() {
  return (
    <g transform="translate(-1 106)" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="-22" cy="22" rx="24" ry="2.3" fill="black" opacity=".2" />
      <path d="M-25 10 L-26 19 L-24 20 L-21 10 M-6 3 L-4 17 L-2 17 L-3 1" fill="#665a47" stroke="#393a30" />
      <path d="M-8 -2 L4 -4 L16 -3.4 L19 -1.6 L4 1.1 L-8 3Z" fill="#a68050" stroke="#443d31" />
      <path d="M5 -3.5 L15 -3" stroke="#ecd0a0" />
      <g transform="rotate(-13)">
        <g className="forge-bellows-leather" stroke="#503a30" strokeWidth=".7">
          <path d="M0 0 L-33 0 Q-37 -9 -26 -20Z" fill="#855942" />
          <path d="M-1 0 L-33 0 L-29 -4Z M-1 0 L-32 -9 L-27 -12Z M-1 0 L-28 -16 L-25 -20Z" fill="#a16e4d" />
        </g>
        <path d="M-1 -1 Q-22 -2.7 -34 -2 L-38 -.6 L-47 -.8 Q-50 0 -47 1.6 L-37 1.4 L-33 2.6 Q-17 3 -1 1Z" fill="#735544" stroke="#413a30" />
        <g className="forge-bellows-board">
          <path d="M-1 -1 Q-22 -2.7 -35 -2 L-38 -.7 L-47 -.9 Q-50 0 -47 1.6 L-37 1.4 L-33 2.5 Q-17 3 -1 1Z" fill="#926847" stroke="#413a30" />
          <path d="M-34 -1.25 Q-20 -2 -7 -.7" fill="none" stroke="#cda076" />
          <circle cx="-29" r=".7" fill="#e0bb8c" /><circle cx="-12" r=".7" fill="#e0bb8c" />
        </g>
      </g>
      <circle r="3.25" fill="#a17c53" stroke="#40382c" /><circle r="1.3" fill="#e6c294" />
    </g>
  )
}

export function ForgeScene({ heat, burst, tempering, stoking = false, pieces }: { heat: number; burst: number; tempering: boolean; stoking?: boolean; pieces?: ScenePiece[] }) {
  const sceneId = useId()
  const pendingDiscovery = useRef(false)
  const [strongStrike, setStrongStrike] = useState(false)
  useEffect(() => { if (burst > 0) pendingDiscovery.current = true }, [burst])

  function nextStrike(event: AnimationEvent<SVGGElement>) {
    if (event.animationName !== 'forge-hammer') return
    setStrongStrike(pendingDiscovery.current)
    pendingDiscovery.current = false
  }

  const quenched = tempering && pieces != null && pieces.length > 0
  const warmth = Math.max(0, Math.min(1, tempering ? 0.25 : heat))

  return (
    <div className={`forge-scene relative select-none${tempering ? ' is-tempering' : stoking ? ' is-stoking' : ''}${quenched ? ' has-pieces' : ''}${strongStrike ? ' is-discovery' : ''}`} style={{ '--forge-heat': warmth } as CSSProperties} aria-hidden="true">
      <svg viewBox="0 0 240 150">
        <defs>
          <clipPath id={`${sceneId}-billet-clip`}><use href={`#${sceneId}-billet`} /></clipPath>
          <linearGradient id={`${sceneId}-heat-front`} gradientUnits="userSpaceOnUse" x1="96" x2="105" y1="0" y2="0">
            <stop stopColor="var(--fire)" stopOpacity="0" />
            <stop offset=".48" stopColor="color-mix(in srgb, var(--fire) 55%, var(--gold-deep))" />
            <stop offset="1" stopColor="var(--fire)" />
          </linearGradient>
          <linearGradient id={`${sceneId}-copper`} gradientUnits="userSpaceOnUse" x1="71" x2="167" y1="80" y2="80">
            <stop stopColor="var(--fire)" stopOpacity="0" />
            <stop offset=".25" stopColor="var(--fire)" stopOpacity=".7" />
            <stop offset=".52" stopColor="var(--accent)" />
            <stop offset="1" stopColor="var(--fire)" stopOpacity="0" />
          </linearGradient>
          <radialGradient id={`${sceneId}-reflected-heat`}>
            <stop stopColor="var(--fire)" stopOpacity=".6" /><stop offset="1" stopColor="var(--fire)" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Ground shadow */}
        <ellipse cx="124" cy="123" rx="78" ry="7" fill="black" opacity="0.35" />
        <Bellows />

        <g className="forge-brazier" stroke="var(--metal-edge-strong)" strokeWidth="1" strokeLinejoin="round">
          <ellipse cx="35" cy="125" rx="25" ry="3" fill="black" opacity="0.2" stroke="none" />
          <path d="M23 118 L20 125 M47 118 L50 125" strokeWidth="2" />
          <path d="M15 105 H55 L51 118 Q35 125 19 118Z" fill="var(--stage)" />
          <ellipse cx="35" cy="105" rx="20" ry="5" fill="var(--canvas)" />
          <g className="forge-coals" fill="var(--fire)" stroke="none">
            <path id={`${sceneId}-coals`} d="M19 104 L25 101 L31 105 L26 108Z M31 104 L37 100 L44 104 L39 108Z M43 106 L48 102 L53 105 L49 108Z" />
            <use className="forge-coal-glow" href={`#${sceneId}-coals`} fill="#ffca80" />
          </g>
          <g className="forge-flame-draft">
            <g className="forge-flame" style={{ '--flame-duration': '1.7s', '--flame-delay': '-0.4s' } as CSSProperties} stroke="none">
              <path d="M23 105 C17 98 28 94 25 85 C36 94 30 96 33 101 C35 106 29 108 23 105Z" fill="var(--fire)" />
            </g>
            <g className="forge-flame" style={{ '--flame-duration': '2.3s', '--flame-delay': '-1.1s' } as CSSProperties} stroke="none">
              <path d="M29 106 C22 96 38 92 34 76 C49 89 36 94 43 100 C46 107 37 109 29 106Z" fill="var(--fire)" />
              <path d="M32 105 C28 100 36 96 35 89 C41 97 35 98 39 102 C42 106 36 108 32 105Z" fill="var(--gold-bright)" />
            </g>
            <g className="forge-flame" style={{ '--flame-duration': '1.3s', '--flame-delay': '-0.8s' } as CSSProperties} stroke="none">
              <path d="M42 106 C37 100 49 95 47 87 C57 98 48 98 51 103 C53 108 46 109 42 106Z" fill="var(--fire)" />
            </g>
          </g>
          <path d="M16 108 Q35 115 54 108 M24 113 L26 120 M46 113 L44 120" fill="none" />
        </g>

        {/* Anvil, with a highlight along its top edge */}
        <g className="forge-anvil">
          <path d="M60 78 H182 Q198 78 204 68 L208 78 Q202 92 180 94 H162 L156 108 H172 V120 H70 V108 H86 L80 94 H68 Q56 92 60 78 Z" fill="var(--stage)" stroke="var(--metal-edge-strong)" strokeWidth="1.2" />
          <path d="M64 80 H178 Q190 80 196 72" fill="none" stroke="color-mix(in srgb, white 35%, transparent)" strokeWidth="1" strokeLinecap="round" opacity="0.5" />
          <g className="forge-anvil-reflection">
            <path d="M78 79 H160 L153 83 Q135 91 111 90 Q87 88 78 79Z" fill={`url(#${sceneId}-reflected-heat)`} />
            <path d="M71 79.4 H167" stroke={`url(#${sceneId}-copper)`} strokeWidth="1.8" />
          </g>
          <path className="forge-contact-edge" d="M99 80 H145" fill="none" stroke="var(--fire)" strokeWidth="1.2" strokeLinecap="round" />
        </g>

        {/* The billet passes between the water and the near wall of the trough. */}
        <ellipse cx="200" cy="132" rx="25" ry="3" fill="black" opacity=".18" />
        <ellipse className="forge-water" cx="200" cy="111" rx="24" ry="5" fill="var(--trough-water)" stroke="var(--metal-edge-strong)" />
        <path d="M203 108.5 Q210 108 216 110" fill="none" stroke="var(--water)" opacity=".65" strokeLinecap="round" />
        <g className="forge-transfer">
          <rect id={`${sceneId}-billet`} className="forge-piece" x="104" y="71" width="34" height="7" rx="2" fill="var(--fire)" opacity={0.45 + warmth * 0.55} />
          <g clipPath={`url(#${sceneId}-billet-clip)`}>
            <rect className="forge-residual-heat" x="96" y="71" width="44" height="7" fill={`url(#${sceneId}-heat-front)`} />
          </g>
          <rect className="forge-piece-flash" x="105" y="71.5" width="32" height="4.5" rx="1.2" fill="var(--gold-bright)" />
          <path className="forge-wet-edge" d="M106 72 H130 L126 73.5 H106Z" fill="color-mix(in srgb, var(--muted) 35%, white)" />
          <g className="forge-tongs" stroke="var(--ink-muted)" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path className="forge-tong-jaw" d="M132 71 H137 L143 74 Q153 77 160 75" />
            <path d="M132 77 H137 L143 74 Q153 68 160 67" />
            <circle cx="143" cy="74" r="1.5" fill="var(--gold)" stroke="var(--stage)" strokeWidth=".7" />
          </g>
          <g transform="translate(107 77.5) rotate(12)" fill="var(--water)">
            <path className="forge-drip" d="M0 0 C-.2 1.5 -1.5 2.3 -1.5 3.5 A1.5 1.5 0 0 0 1.5 3.5 C1.5 2.3 .2 1.5 0 0Z" />
          </g>
        </g>
        <path d="M176 111 Q200 112 224 111 C221 118 179 118 176 111Z" fill="var(--trough-water)" opacity=".67" />
        <path className="forge-water-crest" d="M180 111 Q186 112 181 103 Q185 104 188 109 Q191 111 194 102 Q195 111 200 110 Q203 110 207 105 Q205 112 201 113 Q188 115 180 111Z" fill="var(--water)" />
        <ellipse className="forge-ripple" cx="200" cy="111" rx="22" ry="3.5" stroke="var(--water)" fill="none" />
        <ellipse className="forge-drip-ring" cx="186.4" cy="111" rx="7" ry="1.5" stroke="var(--water)" fill="none" />
        <g stroke="var(--metal-edge-strong)" strokeLinejoin="round">
          <path d="M176 111 C179 118 221 118 224 111 L221 127 Q200 136 179 127Z" fill="var(--stage)" />
          <path d="M178 120 Q200 129 222 120 M184 115 L186 128 M216 115 L214 128" fill="none" />
        </g>
        <g transform="translate(116 65)" fill="var(--fire)" pointerEvents="none">
          {FORGE_EMBERS.map((ember, index) => <circle key={index} className="forge-ambient-ember" cx={ember.x} r={ember.size} style={{ '--ember-drift': `${ember.drift}px`, '--ember-rise': `${ember.rise}px`, '--ember-delay': ember.delay } as CSSProperties} />)}
        </g>
        <g fill="none" stroke="var(--muted)" strokeWidth="0.8" strokeLinecap="round" pointerEvents="none">
          <path className="forge-heat-haze" d="M109 67 C104 63 113 60 109 55 S113 47 110 43" style={{ '--haze-delay': '0s' } as CSSProperties} />
          <path className="forge-heat-haze" d="M130 66 C125 61 134 58 130 54 S134 46 131 42" style={{ '--haze-delay': '-1.2s' } as CSSProperties} />
        </g>
        <g transform="translate(192 111)" fill="var(--water)">
          {QUENCH_DROPS.map(drop => <circle key={drop.x} className="forge-drop" cx={drop.x} r={drop.r} style={{ '--dx': `${drop.dx}px`, '--rise': `${drop.rise}px` } as CSSProperties} />)}
        </g>
        <g fill="var(--ink-muted)">
          <path className="forge-steam" d="M188 110 C192 103 179 101 184 92 C187 87 183 84 181 82 C192 86 185 92 188 96 C192 101 196 105 188 110Z" style={{ '--steam-drift': '-9px' } as CSSProperties} />
          <path className="forge-steam" d="M198 111 C203 104 190 99 196 90 C202 82 196 77 194 74 C207 81 198 90 199 94 C201 100 207 105 198 111Z" style={{ '--steam-drift': '3px', '--steam-lag': '45ms' } as CSSProperties} />
          <path className="forge-steam" d="M205 111 C201 104 214 100 208 92 C219 98 209 105 205 111Z" style={{ '--steam-drift': '9px', '--steam-lag': '80ms' } as CSSProperties} />
        </g>

        <g transform="translate(116 71)" fill="var(--fire)" pointerEvents="none">
          {STRIKE_SPARKS.map((spark, index) => (
            <g key={index} className={`forge-spark${spark.extra ? ' is-extra' : ''}`} style={{ '--dx': `${spark.dx}px`, '--dy': `${spark.dy}px` } as CSSProperties}>
              <g transform={`translate(${Math.sign(spark.dx) * 8} 0)`}>
                <circle r={spark.size} />
                {spark.trail > 0 && <path d={`M0 0 l${-Math.sign(spark.dx) * spark.trail} ${spark.trail * 0.6}`} fill="none" stroke="var(--gold-bright)" strokeWidth="1" strokeLinecap="round" />}
              </g>
            </g>
          ))}
        </g>

        {/* Hammer */}
        {/* The half-pixel stroke is part of the striking face: 73.5 - 2.5 = 71. */}
        <g className="forge-hammer-lift" transform="translate(0 -2.5)">
          <g className="forge-hammer" onAnimationStart={nextStrike} onAnimationIteration={nextStrike}>
            <rect x="118" y="58" width="60" height="6" rx="3" fill="color-mix(in srgb, var(--gold-deep) 80%, var(--surface-stone))" />
            <rect x="105" y="45" width="22" height="28" rx="3" fill="var(--muted)" stroke="var(--metal-edge-strong)" strokeWidth="1" />
            <rect x="107" y="47" width="6" height="22" rx="2" fill="color-mix(in srgb, white 45%, transparent)" opacity="0.5" />
          </g>
        </g>

      </svg>
      {quenched && <QuenchedPieces pieces={pieces} />}
    </div>
  )
}

export function HeatGauge({ heat, label, eternal }: { heat: number; label: string; eternal: boolean }) {
  const { t } = useTranslation()
  const pct = Math.round(Math.max(0.04, Math.min(1, heat)) * 100)
  return (
    <div className="w-full max-w-md flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <Flame size={16} style={{ color: heat > 0.5 ? 'var(--fire)' : 'var(--gold)' }} className={heat > 0.2 ? 'animate-pulse' : ''} />
        <span key={label} className="text-[12px] font-semibold forge-log-in" style={{ color: 'var(--ink)' }}>{label}</span>
        {eternal && (
          <span className="ml-auto text-[9px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded" style={{ color: 'var(--fire)', border: '1px solid color-mix(in srgb, var(--fire) 45%, transparent)' }}>
            ∞ {t('optimizer_intensity_eternal')}
          </span>
        )}
      </div>
      <div
        className="h-2.5 rounded-full overflow-hidden"
        style={{ background: 'var(--canvas)', border: '1px solid var(--line)' }}
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={t('optimizer_heat')}
      >
        <div className="forge-heat-fill h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-[9px]" style={{ color: 'var(--ink-faint)' }}>{eternal ? t('optimizer_heat_eternal_hint') : t('optimizer_heat_hint')}</span>
    </div>
  )
}

export type LogEntry = { id: number; text: string; tone: 'gold' | 'good' | 'fire' | 'muted' }

const TONE: Record<LogEntry['tone'], string> = {
  gold:  'var(--gold)',
  good:  'var(--positive, #5cb85c)',
  fire:  'var(--fire)',
  muted: 'var(--ink-faint)',
}

export function ForgeLog({ entries }: { entries: LogEntry[] }) {
  const { t } = useTranslation()
  return (
    <div className="w-full rounded-lg px-3 py-2" style={{ background: 'var(--surface-void)', border: '1px solid var(--metal-edge)' }}>
      <p className="text-[9px] font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--gold)' }}>📜 {t('optimizer_log_title')}</p>
      <ul className="space-y-0.5 max-h-[96px] overflow-hidden" aria-live="polite">
        {entries.length === 0 && <li className="text-[10px] italic" style={{ color: 'var(--ink-faint)' }}>{t('optimizer_log_empty')}</li>}
        {entries.map(e => (
          <li key={e.id} className="forge-log-in text-[10px] leading-snug truncate" style={{ color: TONE[e.tone] }}>
            {e.text}
          </li>
        ))}
      </ul>
    </div>
  )
}

export type ScorePoint = { t: number; score: number; milestone: string | null }

export function ScoreHistory({ history, elapsed = 0 }: { history: ScorePoint[]; elapsed?: number }) {
  const { t, i18n } = useTranslation()
  const id = useId().replace(/:/g, '')
  const plotRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(800)
  const [selected, setSelected] = useState<number | null>(null)
  useEffect(() => {
    if (!plotRef.current || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)))
    observer.observe(plotRef.current)
    return () => observer.disconnect()
  }, [])
  const last = history.at(-1)
  const first = history[0]
  const selectedIndex = selected == null ? null : Math.min(selected, history.length - 1)
  const point = selectedIndex == null ? last : history[selectedIndex]
  const format = (value: number) => Math.round(value).toLocaleString(i18n.language)
  const formatTime = (value: number) => t('optimizer_history_seconds', { value: Number(value.toFixed(1)).toLocaleString(i18n.language) })
  const scores = history.map(h => h.score)
  const min = history.length ? Math.min(...scores) : 0
  const max = history.length ? Math.max(...scores) : 1
  const padding = Math.max(1, max - min) * 0.16
  const low = min - padding
  const high = max + padding
  const W = width, H = 188, LEFT = 62, RIGHT = 18, TOP = 14, BOTTOM = 158
  const tMax = Math.max(5, elapsed, last?.t ?? 0)
  const x = (time: number) => LEFT + (time / tMax) * (W - LEFT - RIGHT)
  const y = (score: number) => BOTTOM - ((score - low) / (high - low)) * (BOTTOM - TOP)
  // A best score holds until the next improvement; sloped interpolation would invent gains.
  const line = first ? `M ${x(first.t)} ${y(first.score)} ${history.slice(1).map(h => `H ${x(h.t)} V ${y(h.score)}`).join(' ')} H ${x(tMax)}` : ''
  const gain = point && first ? point.score - first.score : 0
  const milestone = (selectedIndex == null ? history.filter(h => h.milestone).at(-1) : point)?.milestone
  const yTicks = [max, (min + max) / 2, min].filter((value, index, all) => all.indexOf(value) === index)
  const summary = point ? t('optimizer_history_point', { score: format(point.score), time: formatTime(point.t) }) : t('optimizer_history_waiting')

  return (
    <section className="fg-history" aria-labelledby={`${id}-title`}>
      <div className="fg-history-head">
        <h4 id={`${id}-title`}>{t('optimizer_history_title')}</h4>
        {first && <span className="fg-history-gain">{t('optimizer_history_gain', { value: signed(gain, i18n.language) })}</span>}
      </div>
        <div className="fg-history-plot" ref={plotRef}>
          <svg
            className="fg-history-chart"
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            role={history.length ? 'slider' : 'img'}
            tabIndex={history.length ? 0 : undefined}
            aria-label={t('optimizer_history_explore')}
            aria-describedby={`${id}-help`}
            aria-valuemin={history.length ? 0 : undefined}
            aria-valuemax={history.length ? history.length - 1 : undefined}
            aria-valuenow={history.length ? selectedIndex ?? history.length - 1 : undefined}
            aria-valuetext={summary}
            onPointerMove={e => {
              if (!history.length) return
              const bounds = e.currentTarget.getBoundingClientRect()
              const time = (((e.clientX - bounds.left) / bounds.width * W - LEFT) / (W - LEFT - RIGHT)) * tMax
              setSelected(history.reduce((best, h, index) => Math.abs(h.t - time) < Math.abs(history[best].t - time) ? index : best, 0))
            }}
            onPointerLeave={() => setSelected(null)}
            onFocus={() => setSelected(history.length - 1)}
            onBlur={() => setSelected(null)}
            onKeyDown={e => {
              if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Escape'].includes(e.key)) return
              e.preventDefault()
              e.stopPropagation()
              setSelected(e.key === 'Escape' ? null : e.key === 'Home' ? 0 : e.key === 'End' ? history.length - 1 : Math.max(0, Math.min(history.length - 1, (selectedIndex ?? history.length - 1) + (e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 1))))
            }}
          >
            {yTicks.map(value => <g key={value}><line x1={LEFT} x2={W - RIGHT} y1={y(value)} y2={y(value)} className="fg-history-grid" /><text x={LEFT - 12} y={y(value) + 3} textAnchor="end" className="fg-history-axis">{Intl.NumberFormat(i18n.language, { notation: 'compact', maximumFractionDigits: 1 }).format(value)}</text></g>)}
            {min < 0 && max > 0 && <line x1={LEFT} x2={W - RIGHT} y1={y(0)} y2={y(0)} className="fg-history-zero" />}
            {first && <>
              <path d={line} className="fg-history-line" />
              {history.map((h, index) => h.milestone && <circle key={index} cx={x(h.t)} cy={y(h.score)} r="4" className="fg-history-mark"><title>{h.milestone}</title></circle>)}
            </>}
            {last && <circle cx={x(tMax)} cy={y(last.score)} r="3" className="fg-history-dot" />}
            {selectedIndex != null && point && <g className="fg-history-cursor"><line x1={x(point.t)} x2={x(point.t)} y1={TOP} y2={BOTTOM} /><circle cx={x(point.t)} cy={y(point.score)} r="5" /></g>}
            {Array.from({ length: 5 }, (_, index) => <text key={index} x={x(tMax * index / 4)} y={H - 8} textAnchor={index === 0 ? 'start' : index === 4 ? 'end' : 'middle'} className="fg-history-axis">{formatTime(tMax * index / 4)}</text>)}
          </svg>
          {!history.length && <div className="fg-history-empty">{t('optimizer_history_waiting')}</div>}
        </div>
      <div className="fg-history-foot">
        <span className="fg-history-readout">{point ? summary : t('optimizer_history_waiting')}</span>
        {milestone && <span className="fg-history-event">{milestone}</span>}
      </div>
      <div className="fg-history-legend">
        <span><i />{t('optimizer_history_curve')}</span>
        <span><i className="is-milestone" />{t('optimizer_history_milestone')}</span>
      </div>
      <p id={`${id}-help`} className="sr-only">{t('optimizer_history_hint')} {t('optimizer_history_keyboard')}</p>
    </section>
  )
}

// How much each active stat is worth next to the others, so the leys read
// as exchange rates ("1 AP ≈ 100 Strength").
export function LeyScale({ reqs }: { reqs: ForgeRequirement[] }) {
  const { t } = useTranslation()
  const weighted = reqs.filter(r => r.weight > 0).sort((a, b) => b.weight - a.weight)
  if (weighted.length < 2) return null
  const lightest = weighted[weighted.length - 1]
  const lightMeta = META_MAP.get(lightest.stat)
  const maxLog = Math.log10(weighted[0].weight + 1)
  return (
    <div className="rounded-lg p-2.5 space-y-1" style={{ background: 'var(--surface-void)', border: '1px solid var(--metal-edge)' }}>
      <p className="text-[10px] font-bold tracking-widest uppercase" style={{ color: 'var(--gold)' }}>⚖ {t('optimizer_scale_title')}</p>
      <p className="text-[9px]" style={{ color: 'var(--ink-faint)' }}>{t('optimizer_scale_hint')}</p>
      <div className="grid gap-x-4 gap-y-1 grid-cols-1 sm:grid-cols-2">
        {weighted.slice(0, 10).map(r => {
          const meta = META_MAP.get(r.stat)
          if (!meta) return null
          const ratio = r.weight / lightest.weight
          return (
            <div key={r.stat} className="flex items-center gap-1.5 text-[10px]">
              <img src={statIconUrl(meta.icon)} alt="" width={11} height={11} className="object-contain flex-shrink-0" />
              <span className="w-32 truncate" style={{ color: 'var(--ink-muted)' }}>{t(meta.tKey)}</span>
              <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--surface-stone)' }}>
                <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max(4, (Math.log10(r.weight + 1) / maxLog) * 100)}%`, background: meta.color }} />
              </div>
              <span className="font-mono w-24 text-right truncate" style={{ color: 'var(--ink-faint)' }} title={lightMeta ? t('optimizer_scale_rate', { n: formatRatio(ratio), stat: t(lightMeta.tKey) }) : undefined}>
                ≈ {formatRatio(ratio)} {lightMeta ? t(lightMeta.tKey) : ''}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function formatRatio(n: number): string {
  if (n >= 10) return String(Math.round(n))
  return String(Math.round(n * 10) / 10)
}

// Keeps the raw text while typing; clamps to 1–200 on blur (empty = 200).
export function LevelField({ value, onCommit, label }: { value: number; onCommit: (v: number) => void; label?: string }) {
  const [raw, setRaw] = useState(String(value))
  useEffect(() => { setRaw(String(value)) }, [value])
  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={label}
      value={raw}
      onChange={e => setRaw(e.target.value.replace(/[^0-9]/g, ''))}
      onBlur={() => {
        const n = parseInt(raw, 10)
        const next = clampLevel(isNaN(n) ? null : n)
        setRaw(String(next))
        onCommit(next)
      }}
      onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
      className="w-14 text-right rounded px-1.5 py-0.5 outline-none font-mono text-[11px]"
      style={{ background: 'var(--surface-panel)', border: '1px solid var(--metal-edge)', color: 'var(--ink)' }}
    />
  )
}
