import { lazy, type ComponentType } from 'react'

/**
 * React.lazy that never takes the page down. A chunk that cannot load (a
 * deploy still reaching this edge, a cached 404, offline) renders `fallback`
 * instead of throwing to the root error screen; so does a module that loaded
 * as undefined (entry.client's preloadError handler cancels the error while
 * it reloads the page).
 */
export function safeLazy<M, P extends object>(
  load: () => Promise<M>,
  pick: (module: M) => ComponentType<P> | undefined,
  fallback: ComponentType<P>,
) {
  return lazy(() =>
    load()
      .then(module => ({ default: (module ? pick(module) : undefined) ?? fallback }))
      .catch(() => ({ default: fallback })),
  )
}

/** Fallback for optional extras: nothing at all. */
export const Nothing = () => null
