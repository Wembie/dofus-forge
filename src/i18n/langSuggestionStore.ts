import { create } from 'zustand'

// Kept apart from langSuggestion.ts, which i18n loads at boot on every page:
// zustand in that eager graph split it into its own startup chunk.
/** Lets other bottom notices (EventTeaser) stay out of the way while it is open. */
export const useLangSuggestionStore = create<{ open: boolean }>(() => ({ open: false }))
