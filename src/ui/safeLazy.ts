import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

/**
 * React.lazy that never takes the page down. A chunk that cannot load (a
 * deploy still reaching this edge, a cached 404, offline) renders `fallback`
 * instead of throwing to the root error screen; so does a module that loaded
 * as undefined (entry.client's preloadError handler cancels the error while
 * it reloads the page).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any component: the fallback takes whatever props it is given
type AnyComponent = ComponentType<any>

export function safeLazy<M, C extends AnyComponent>(
  load: () => Promise<M>,
  pick: (module: M) => C | undefined,
  fallback: AnyComponent,
): LazyExoticComponent<C> {
  return lazy(() =>
    load()
      .then(module => ({ default: ((module ? pick(module) : undefined) ?? fallback) as C }))
      .catch(() => ({ default: fallback as C })),
  )
}

/** Fallback for optional extras: nothing at all. */
export const Nothing = () => null
