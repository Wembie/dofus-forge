import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'
import { useCompareStore } from '@/store/compareStore.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { decodeBuild, encodeSnapshot } from './codec.ts'

export function useCompareUrl() {
  const location   = useLocation()
  const loadBuild  = useCompareStore(s => s.loadBuild)
  const equipment  = useDataStore(s => s.equipment)
  const sets       = useDataStore(s => s.sets)
  const pendingRef = useRef<string | null>(null)

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const c = params.get('c')
    // Already on screen (a language switch): loading it again would lose its name.
    const { active, snapshotB } = useCompareStore.getState()
    if (c && !(active && snapshotB && encodeSnapshot(snapshotB) === c)) pendingRef.current = c
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!pendingRef.current || !equipment?.length || !sets?.length) return
    const snap = decodeBuild(pendingRef.current)
    if (snap) {
      loadBuild(snap, snap.n || 'Build B', equipment, sets)
      pendingRef.current = null
    }
  }, [equipment, sets, loadBuild])
}
