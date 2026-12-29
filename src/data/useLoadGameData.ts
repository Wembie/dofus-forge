import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useDataStore } from '@/store/dataStore.ts'
import { whenIdle } from '@/lib/yieldToMain.ts'

const SUPPORTED = ['en', 'es', 'fr', 'pt']

/** Loads item/set data for the active language — BuilderPage does this
 * inline already; pages that render equipment icons without going through
 * the builder (Explore, build detail, My Builds) call this instead. */
export function useLoadGameData({ idle = false }: { idle?: boolean } = {}) {
  const { i18n } = useTranslation()
  const load = useDataStore(s => s.load)
  useEffect(() => {
    const lang = i18n.language.slice(0, 2)
    const run = () => { void load(SUPPORTED.includes(lang) ? lang : 'en') }
    // `idle`: the page reads without the catalog (Explore's cards fill in their
    // stats later), so its parsing waits until the first paint and hydration are done.
    if (!idle || useDataStore.getState().equipment) { run(); return }
    return whenIdle(run)
  }, [load, i18n.language, idle])
}
