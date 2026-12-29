import { StrictMode, startTransition } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { HydratedRouter } from 'react-router/dom'
import { initI18n } from './i18n/index.ts'
import { langFromPath } from './i18n/langPath.ts'
import { initTheme } from './ui/ThemeToggle.tsx'
import { installItemImageFallback } from './data/loaders.ts'
import { shouldRecoverChunk } from './ui/chunkRecovery.ts'

// A chunk that fails to load (usually a deploy swapping the assets) reloads
// the page, at most once every few minutes and never while offline (a reload
// then lands on the browser's offline page). Only a reload silences the
// error: otherwise the import rejects and safeLazy shows its fallback.
window.addEventListener('vite:preloadError', event => {
  let storage: Storage
  try { storage = sessionStorage } catch { return }
  if (!shouldRecoverChunk(navigator.onLine, storage)) return
  event.preventDefault()
  window.location.reload()
})

initTheme()
installItemImageFallback()

// The page's text is already on screen from the HTML. Hydrating only once
// its language is loaded makes the first client render match it exactly.
initI18n(langFromPath(window.location.pathname)).finally(() => {
  startTransition(() => {
    hydrateRoot(
      document,
      <StrictMode>
        <HydratedRouter />
      </StrictMode>,
    )
  })
})
