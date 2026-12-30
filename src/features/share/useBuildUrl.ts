import { useEffect, useRef } from 'react'
import { useLocation, useNavigate, useNavigation } from 'react-router'
import { useBuildStore } from '@/store/buildStore.ts'
import { encodeBuildState, openBuild } from '@/store/historyStore.ts'
import { noteOpenedBuild } from './buildDraft.ts'
import { decodeBuild } from './codec.ts'

/** How long the build has to stay unchanged before the router is told about the new address. */
export const ROUTER_SYNC_DELAY = 400

function buildQuery(): string | null {
  const state = useBuildStore.getState()
  if (!state.selectedClass) return null
  const query = new URLSearchParams()
  query.set('b', encodeBuildState(state))
  if (state.linkedBuildId) query.set('edit', state.linkedBuildId)
  else if (state.forkOf) query.set('fork', state.forkOf)
  return query.toString()
}

function sameBuildQuery(search: string, query: string): boolean {
  const current = new URLSearchParams(search)
  const next    = new URLSearchParams(query)
  return current.get('b') === next.get('b')
    && current.get('edit') === next.get('edit')
    && current.get('fork') === next.get('fork')
}

/**
 * Syncs build state ↔ URL query params `b` (snapshot), `edit` (linked
 * build id) and `fork` (public build it was remixed from).
 *
 * - On mount: reads `?b=` from the URL, restores build via applySnapshot.
 *   Restoration is delayed until equipment data is loaded. `?edit=` is
 *   restored alongside it.
 * - On store change: updates `?b=`/`?edit=` in the URL (replace history — no
 *   back-button spam).
 *
 * The address bar is written with history.replaceState, at most once per
 * frame: a router navigation on every edit re-rendered the whole route tree.
 * The router itself is brought up to date once the build settles, so the
 * links built from its location (the language switcher) carry the current
 * build. The entry's history.state (the router's key and index) is kept, so
 * back/forward still resolve.
 *
 * `linkedBuildId` isn't part of BuildSnapshot (it has no meaning for a
 * build loaded from a plain share link), but it still needs to survive a
 * refresh after "Load"/"Edit" from My Builds or a build's own page —
 * otherwise hitting Update post-refresh silently published a duplicate
 * instead of updating the original, since the planner had no way left to
 * know which build it was editing.
 *
 * Call it from a component that renders nothing else: it reads the router
 * location, which re-renders its caller on every navigation.
 */
export function useBuildUrl() {
  const navigate        = useNavigate()
  const location        = useLocation()
  const navigating      = useNavigation().state !== 'idle'
  const applySnapshot   = useBuildStore(s => s.applySnapshot)
  const setLinkedBuildId = useBuildStore(s => s.setLinkedBuildId)
  const setForkOf       = useBuildStore(s => s.setForkOf)
  const equipment       = useBuildStore(s => s._equipment)
  const pendingSnap     = useRef<ReturnType<typeof decodeBuild>>(null)
  const pendingEditId   = useRef<string | null>(null)
  const pendingForkOf   = useRef<string | null>(null)
  const syncingRef      = useRef(false)  // prevents circular update
  // Read by the store subscriber, which must not resubscribe on every navigation.
  const routerRef       = useRef({ navigate, location, navigating })
  routerRef.current     = { navigate, location, navigating }

  // 1. Parse URL once on mount
  useEffect(() => {
    const params  = new URLSearchParams(location.search)
    const encoded = params.get('b')
    pendingEditId.current = params.get('edit')
    pendingForkOf.current = params.get('fork')
    if (!encoded) return
    const snap = decodeBuild(encoded)
    if (!snap) return
    // Hold snapshot until equipment data is ready
    pendingSnap.current = snap
  }, [])  // eslint-disable-line react-hooks/exhaustive-deps

  // 2. Apply pending snapshot (and linked build id) when equipment loads
  useEffect(() => {
    const snap = pendingSnap.current
    if (!snap || equipment.length === 0) return
    syncingRef.current = true
    openBuild(() => {
      applySnapshot(snap)
      if (pendingEditId.current) setLinkedBuildId(pendingEditId.current)
      else if (pendingForkOf.current) setForkOf(pendingForkOf.current)
    })
    noteOpenedBuild()
    pendingSnap.current = null
    pendingEditId.current = null
    pendingForkOf.current = null
    syncingRef.current = false
  }, [equipment, applySnapshot, setLinkedBuildId, setForkOf])

  // 3. Write the URL after store mutations, coalesced
  useEffect(() => {
    let frame: number | null = null
    let routerTimer: ReturnType<typeof setTimeout> | undefined

    const syncRouter = () => {
      const { navigate, location, navigating } = routerRef.current
      // Another navigation would cancel the one under way (publishing opens the
      // build's page), which leaves the address and the router in step anyway.
      if (navigating) return
      const search = window.location.search
      if (location.search === search) return
      // Same path as the router's (basename-relative), with the address bar's query.
      navigate(`${location.pathname}${search}`, { replace: true, preventScrollReset: true })
    }

    const writeUrl = () => {
      frame = null
      const query = buildQuery()
      if (query === null || sameBuildQuery(window.location.search, query)) return
      // Preserve the current language path (/es, /fr, /pt) — hardcoding
      // '/' here would silently bounce the user back to English on
      // every build mutation.
      window.history.replaceState(window.history.state, '', `${window.location.pathname}?${query}`)
      clearTimeout(routerTimer)
      routerTimer = setTimeout(syncRouter, ROUTER_SYNC_DELAY)
    }

    const unsubscribe = useBuildStore.subscribe(state => {
      if (syncingRef.current || !state.selectedClass) return
      if (frame === null) frame = requestAnimationFrame(writeUrl)
    })
    // No flush on unmount: by then the address bar shows the next page.
    return () => {
      unsubscribe()
      if (frame !== null) cancelAnimationFrame(frame)
      clearTimeout(routerTimer)
    }
  }, [])
}

/** useBuildUrl() in a leaf that renders nothing, so router updates stay here. */
export function BuildUrlSync(): null {
  useBuildUrl()
  return null
}
