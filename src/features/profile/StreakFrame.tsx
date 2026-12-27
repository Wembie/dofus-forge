import { useEffect, type ReactNode } from 'react'
import type { StreakFrameTier } from './milestones.ts'
import { cosmeticFrameOf, type FrameSelection } from '@/features/cosmetics/frames.ts'
import { useCosmeticAssets } from '@/features/cosmetics/assets.ts'
import { ensureCosmeticCatalog } from '@/features/cosmetics/store.ts'
import './streakFrame.css'

export function StreakFrameOrnament({ tier, frameMode = 'auto', frameCosmeticId }: { tier: StreakFrameTier | null } & FrameSelection) {
  const assets = useCosmeticAssets(s => s.items)
  const needsCatalog = frameMode === 'custom' && !cosmeticFrameOf(frameCosmeticId, assets)
  useEffect(() => { if (needsCatalog) ensureCosmeticCatalog(frameCosmeticId) }, [needsCatalog, frameCosmeticId])
  if (frameMode === 'none') return null
  if (frameMode === 'custom') {
    const frame = cosmeticFrameOf(frameCosmeticId, assets)
    return frame ? <img className="streak-frame-ornament" src={frame.assetPath} alt="" aria-hidden="true" width={120} height={120}
      style={{ inset: `${-frame.outset}%`, width: `${100 + frame.outset * 2}%`, height: `${100 + frame.outset * 2}%` }} /> : null
  }
  if (!tier) return null
  const engraved = tier !== 'bronze'
  const crest = tier === 'gold' || tier === 'molten'
  return (
    <svg className="streak-frame-ornament" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      <circle className="frame-rim" cx="60" cy="60" r="54" />
      {engraved && <circle className="frame-etch" cx="60" cy="60" r="57" />}
      <path className="frame-clasp" d="M2 56 6 53 12 56 12 64 6 67 2 64ZM108 56 114 53 118 56 118 64 114 67 108 64Z" />
      <path className="frame-rivet" d="M5 59H9V61H5ZM111 59H115V61H111Z" />
      {engraved && <path className="frame-clasp" d="M54 5 60 2 66 5 64 10H56Z" />}
      {crest ? (
        <g>
          <path className="frame-clasp" d="M48 110 54 107H66L72 110 67 117 60 120 53 117Z" />
          <path className="frame-stamp" d="M53 110H67L65 113H62V115H65V116H55V115H58V113H56Z" />
          {tier === 'molten' && <path className="frame-inlay" d="M59 2 62 5 60 8 57 5ZM3 60 6 57 9 60 6 63ZM111 60 114 57 117 60 114 63Z" />}
        </g>
      ) : <path className="frame-clasp" d="M56 111H64L66 115 60 118 54 115Z" />}
    </svg>
  )
}

export function StreakFrame({ tier, children, frameMode = 'auto', frameCosmeticId }: { tier: StreakFrameTier | null; children: ReactNode } & FrameSelection) {
  return <span className="streak-frame" data-tier={frameMode === 'auto' ? tier ?? undefined : undefined} data-frame={frameMode === 'custom' ? frameCosmeticId : frameMode}>{children}<StreakFrameOrnament tier={tier} frameMode={frameMode} frameCosmeticId={frameCosmeticId} /></span>
}
