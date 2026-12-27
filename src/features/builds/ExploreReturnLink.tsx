import { useSyncExternalStore, type ReactNode } from 'react'
import { Link } from 'react-router'
import { EXPLORE_RETURN_STATE, exploreReturnPath } from './exploreReturn.ts'

const noSubscription = () => () => {}

/** A link back to Explore with the filters, page and scroll the reader left it with.
 * Prerendered HTML has no session, so it starts as plain /explore and updates on hydration. */
export function ExploreReturnLink({ prefix, className, children }: { prefix: string; className?: string; children: ReactNode }) {
  const to = useSyncExternalStore(noSubscription, () => exploreReturnPath(prefix), () => `/${prefix}explore`)
  return <Link className={className} to={to} state={EXPLORE_RETURN_STATE}>{children}</Link>
}
