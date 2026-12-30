import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RotateCcw, RotateCw, Footprints } from 'lucide-react'
import { CharacterRenderer, type Entity, type Layer } from '@/lib/character/renderer.ts'
import { loadAnimation, loadBone, loadLooks, loadSkin, type BoneDef } from '@/lib/character/assets.ts'
import { companionProps, loadCompanionLook, loadWorn, type CompanionLook, type Worn } from '@/lib/character/dress.ts'
import type { Animation } from '@/lib/character/anim.ts'
import { hiddenParts } from '@/lib/character/slots.ts'
import { coveredByDialog } from '@/lib/character/stageCover.ts'

type Motion = 'idle' | 'walk' | 'run' | 'combat' | 'enter'
type Box = [number, number, number, number]

// Pets/mounts have no combat poses of their own, so they keep standing (idle) for both.
const MOTIONS: Record<Motion, { bone: string; anim: string; creature: string }> = {
  idle:   { bone: '1-static',   anim: 'AnimStatiqueExplo0',             creature: 'AnimStatique' },
  walk:   { bone: '1-movement', anim: 'AnimMarche',                     creature: 'AnimMarche' },
  run:    { bone: '1-movement', anim: 'AnimCourse',                     creature: 'AnimCourse' },
  // The battle stance held between turns.
  combat: { bone: '1-static',   anim: 'AnimStatiqueCombat0',            creature: 'AnimStatique' },
  // The transition the client plays once a fight starts, previewed here as its own pose.
  enter:  { bone: '1-static',   anim: 'AnimCourse_to_AnimStatiqueCombat0', creature: 'AnimStatique' },
}
const NEXT_MOTION: Record<Motion, Motion> = { idle: 'walk', walk: 'run', run: 'combat', combat: 'enter', enter: 'idle' }

/** Eight facings, clockwise from east. Facings without their own timeline mirror their twin. */
const FACINGS: { file: number; mirror: boolean }[] = [
  { file: 0, mirror: false },
  { file: 1, mirror: false },
  { file: 2, mirror: false },
  { file: 1, mirror: true },
  { file: 0, mirror: true },
  { file: 5, mirror: false },
  { file: 6, mirror: false },
  { file: 5, mirror: true },
]

/** Hook nodes a bone animates for what it carries. */
const PET_HOOK = 'carried_1_0'
const RIDER_HOOK = 'carried_2_0'
/** The rider skeleton only sits; the mount does the moving. */
const RIDER_BONE = '2'
const RIDER_ANIM = 'AnimStatique'

/** World box the canvas frames: body, hair and swinging arms, feet on the floor line. */
const FRAME_BOX: Box = [-64, -14, 128, 222]
/** Frames to wait for the browser to give lost graphics back before showing the portrait. */
const LOST_FRAMES = 180
/** Breathing room around a measured scene, for the frames after the first. */
const FIT_MARGIN = 0.14

interface Figure {
  def: BoneDef
  anim: Animation
  own?: Entity['own']
}

type Companion =
  | { kind: 'pet'; figure: Figure; look: CompanionLook }
  | { kind: 'mount'; figure: Figure; rider: Figure; look: CompanionLook }

interface Props {
  breed: number
  gender: 'male' | 'female'
  /** item equipped in the companion slot: a pet walks beside, a petsmount is ridden */
  companion?: number
  /** equipped hat, cape and shield item ids, drawn on the character */
  gear?: number[]
  width: number
  height: number
  onError?: () => void
}

/**
 * Creatures don't all ship every motion and facing (some pets only have one
 * idle pose): fall back to the same motion in another facing, then to idle.
 */
function pickAnim(def: BoneDef, anim: string): string {
  if (def.anims[anim]) return anim
  const [, motion, file] = /^(.*)_(\d)$/.exec(anim) ?? [anim, anim, '1']
  const names = Object.keys(def.anims)
  const facing = (m: string) => [`${m}_${file}`, `${m}_1`, `${m}_5`, `${m}_0`].find(n => def.anims[n]) ?? names.find(n => n.startsWith(`${m}_`))
  return facing(motion) ?? facing('AnimStatique') ?? names[0] ?? anim
}

async function loadFigure(bone: string, anim: string): Promise<Figure> {
  const def = await loadBone(bone)
  const [animation, own] = await Promise.all([
    loadAnimation(bone, pickAnim(def, anim)),
    def.graphics?.length ? loadSkin(`b${bone}`) : Promise.resolve(null),
  ])
  return { def, anim: animation, own: own && def.graphics ? { layer: own, names: def.graphics } : undefined }
}

function frameIndex(figure: Figure, elapsed: number) {
  return Math.floor((elapsed / 1000) * figure.def.fps) % Math.max(1, figure.anim.frames.length)
}

/**
 * Frames a scene with a companion: its first frame, padded, kept symmetric
 * around the character so turning doesn't shift it.
 */
function fitBox(measured: Box | null, mounted: boolean): Box {
  if (!measured) return FRAME_BOX
  const [mx, my, mw, mh] = measured
  const half = Math.max(Math.abs(mx), Math.abs(mx + mw)) * (1 + FIT_MARGIN)
  const bottom = Math.min(FRAME_BOX[1], my - mh * FIT_MARGIN / 2)
  const top = mounted ? my + mh * (1 + FIT_MARGIN / 2) : Math.max(FRAME_BOX[1] + FRAME_BOX[3], my + mh)
  const width = Math.max(FRAME_BOX[2], half * 2)
  return [-width / 2, bottom, width, top - bottom]
}

export function CharacterStage({ breed, gender, companion, gear, width, height, onError }: Props) {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [facing, setFacing] = useState(1)
  const [motion, setMotion] = useState<Motion>('idle')
  const [ready, setReady] = useState(false)
  const lookRef = useRef<{ skins: Layer[]; colors: number[]; scale: number; breed: number; female: boolean; head: number } | null>(null)
  const playerRef = useRef<Figure | null>(null)
  const companionRef = useRef<Companion | null>(null)
  const wornRef = useRef<Worn[]>([])
  const versionRef = useRef(0)
  /** The pose on screen, to return to when the next one cannot load. */
  const poseRef = useRef<{ motion: Motion; facing: number } | null>(null)
  const onErrorRef = useRef(onError)
  onErrorRef.current = onError
  const fail = (err: unknown) => {
    console.warn('character stage unavailable', err)
    onErrorRef.current?.()
  }
  const facingRef = useRef(facing)
  facingRef.current = facing

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let renderer: CharacterRenderer
    try {
      renderer = new CharacterRenderer(canvas)
    } catch (err) {
      fail(err)
      return
    }
    let raf = 0
    let drawn = ''
    let lostFrames = 0
    // Off screen (a hidden mobile tab, scrolled away) the stage draws nothing;
    // back in view it repaints, since the canvas may have been cleared.
    let onScreen = true
    const seen = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(entries => {
        const next = entries[entries.length - 1]?.isIntersecting ?? true
        if (next && !onScreen) drawn = ''
        onScreen = next
      })
      : null
    seen?.observe(canvas)
    let fitted: { version: number; box: Box } | null = null
    const start = performance.now()
    const tick = (now: number) => {
      if (renderer.lost) {
        drawn = ''
        if (++lostFrames === LOST_FRAMES) fail(new Error('WebGL context lost'))
      } else lostFrames = 0
      const look = lookRef.current
      const player = playerRef.current
      if (look && player && onScreen && !renderer.lost && !coveredByDialog(canvas)) {
        // rAF timestamps can predate `start`; clamp so the index never goes negative.
        // Reduced motion: hold the idle pose on its first frame.
      const elapsed = still.matches ? 0 : Math.max(0, now - start)
        const { mirror } = FACINGS[facingRef.current]
        const extra = companionRef.current
        const lead = extra?.kind === 'mount' ? extra.figure : player
        const leadFrame = frameIndex(lead, elapsed)
        const extraFrame = extra ? frameIndex(extra.kind === 'mount' ? extra.rider : extra.figure, elapsed) : -1
        const key = `${versionRef.current}:${leadFrame}:${extraFrame}:${window.devicePixelRatio}`
        if (key !== drawn) {
          drawn = key
          const figureEntity = (f: Figure, frame: number, rest: Partial<Entity>): Entity => ({
            frame: f.anim.frames[frame] ?? [], nodes: f.def.nodes, skins: [], own: f.own,
            x: 0, y: 0, scale: 1, mirror, ...rest,
          })
          const worn = wornRef.current.map(w => w.layer)
          const hidden = hiddenParts(wornRef.current.map(w => w.rules), look, FACINGS[facingRef.current].file)
          const dressed = { skins: [...worn, ...look.skins], worn, hidden, colors: look.colors }
          const scene = (lf: number, ef: number): Entity => {
            if (extra?.kind === 'mount') {
              const rider = figureEntity(extra.rider, ef, dressed)
              return figureEntity(extra.figure, lf, { ...companionProps(extra.look, look.scale), hooks: { [RIDER_HOOK]: rider } })
            }
            const root = figureEntity(player, lf, dressed)
            if (extra?.kind === 'pet') root.hooks = { [PET_HOOK]: figureEntity(extra.figure, ef, companionProps(extra.look, look.scale)) }
            return root
          }
          if (!extra) fitted = null
          else if (fitted?.version !== versionRef.current) {
            fitted = { version: versionRef.current, box: fitBox(renderer.measure([scene(0, 0)]), extra.kind === 'mount') }
          }
          renderer.render([scene(leadFrame, extraFrame)], fitted?.box ?? FRAME_BOX)
        }
      }
      raf = requestAnimationFrame(tick)
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)')
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      seen?.disconnect()
      renderer.dispose()
    }
  }, [])

  // The canvas only takes its new size when drawn, and a held pose is not redrawn.
  useEffect(() => { versionRef.current++ }, [width, height])

  useEffect(() => {
    let cancelled = false
    setReady(false)
    ;(async () => {
      const looks = await loadLooks()
      const look = looks[breed]?.[gender]
      if (!look) throw new Error(`no look for breed ${breed}`)
      const [body, head] = await Promise.all([loadSkin(look.body), loadSkin(look.head)])
      if (cancelled) return
      lookRef.current = {
        skins: [head, body], colors: look.colors, scale: look.scale ?? 100,
        breed, female: gender === 'female', head: look.head,
      }
      versionRef.current++
      setReady(true)
    })().catch(err => { if (!cancelled) fail(err) })
    return () => { cancelled = true }
  }, [breed, gender])

  useEffect(() => {
    let cancelled = false
    const { bone, anim } = MOTIONS[motion]
    ;(async () => {
      const figure = await loadFigure(bone, `${anim}_${FACINGS[facing].file}`)
      if (cancelled) return
      playerRef.current = figure
      poseRef.current = { motion, facing }
      versionRef.current++
    })().catch(err => {
      if (cancelled) return
      const pose = poseRef.current
      if (!pose) return fail(err)
      console.warn('pose unavailable', err)
      setMotion(pose.motion)
      setFacing(pose.facing)
    })
    return () => { cancelled = true }
  }, [motion, facing])

  const gearKey = (gear ?? []).filter(Boolean).join(',')
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const worn = await loadWorn(gearKey ? gearKey.split(',') : [])
      if (cancelled) return
      wornRef.current = worn
      versionRef.current++
    })().catch(err => console.warn('gear unavailable', err))
    return () => { cancelled = true }
  }, [gearKey])

  useEffect(() => {
    let cancelled = false
    const clear = () => {
      companionRef.current = null
      versionRef.current++
    }
    if (!companion) {
      clear()
      return
    }
    const file = FACINGS[facing].file
    const anim = `${MOTIONS[motion].creature}_${file}`
    ;(async () => {
      const look = await loadCompanionLook(companion)
      let next: Companion | null = null
      if (look?.kind === 'mount') {
        const [figure, rider] = await Promise.all([
          loadFigure(look.bone, anim),
          loadFigure(RIDER_BONE, `${RIDER_ANIM}_${file}`),
        ])
        next = { kind: 'mount', figure, rider, look }
      } else if (look) {
        next = { kind: 'pet', figure: await loadFigure(look.bone, anim), look }
      }
      if (cancelled) return
      companionRef.current = next
      versionRef.current++
    })().catch(err => {
      // A companion that fails to load just isn't shown; the character stays.
      console.warn('companion unavailable', err)
      if (!cancelled) clear()
    })
    return () => { cancelled = true }
  }, [companion, motion, facing])

  const btn = 'character-stage-button'

  return (
    <div className="flex flex-col items-center gap-1" style={{ width }}>
      <canvas
        ref={canvasRef}
        style={{ width, height, opacity: ready ? 1 : 0, transition: 'opacity 200ms' }}
        aria-label={t('character_stage_label')}
      />
      <div className="flex justify-center gap-1">
        <button className={btn} title={t('character_rotate_left')} aria-label={t('character_rotate_left')}
          onClick={() => setFacing(f => (f + 7) % 8)}>
          <RotateCcw size={13} />
        </button>
        <button className={btn} style={motion === 'idle' ? undefined : { color: 'var(--accent)', borderColor: 'var(--accent)' }}
          title={t(`character_motion_${NEXT_MOTION[motion]}`)} aria-label={t(`character_motion_${NEXT_MOTION[motion]}`)}
          onClick={() => setMotion(m => NEXT_MOTION[m])}>
          <Footprints size={13} />
        </button>
        <button className={btn} title={t('character_rotate_right')} aria-label={t('character_rotate_right')}
          onClick={() => setFacing(f => (f + 1) % 8)}>
          <RotateCw size={13} />
        </button>
      </div>
    </div>
  )
}
