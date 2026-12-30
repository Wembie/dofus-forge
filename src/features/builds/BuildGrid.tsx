import { BuildCard } from './BuildCard.tsx'
import type { BuildRow } from './publicBuilds.ts'

/** A grid of build cards. No Suspense boundary per card: on a prerendered page
 * the parent re-renders right after hydration (filters from the URL, new
 * callbacks), and props reaching a boundary still dehydrated force it to
 * hydrate at once or drop its HTML, which measured far slower than one pass.
 * Off-screen cards skip layout instead (content-visibility in buildCard.css). */
export function BuildGrid({ builds, className = 'build-grid', activeTag, onTag }: {
  builds: BuildRow[]
  className?: string
  activeTag?: string | null
  onTag?: (name: string) => void
}) {
  return (
    <div className={className}>
      {builds.map(build => <BuildCard key={build.id} build={build} activeTag={activeTag} onTag={onTag} />)}
    </div>
  )
}
