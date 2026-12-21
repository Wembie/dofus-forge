import type { User } from '@supabase/supabase-js'

/** Effective date of each document. Bump one when its text changes in
 * substance: every signed-in user is asked to accept that document again. */
export const LEGAL_VERSIONS = {
  terms:   '2026-11-09',
  privacy: '2026-12-13',
} as const

export type LegalDoc = keyof typeof LEGAL_VERSIONS
export const LEGAL_DOCS: LegalDoc[] = ['terms', 'privacy']

/** Stored in the user's auth metadata, which is the record of when and to
 * which version they agreed (proof of consent under GDPR art. 7 and
 * Colombian Law 1581). */
export type LegalAcceptance = Partial<Record<`${LegalDoc}_version` | `${LegalDoc}_accepted_at`, string>>

export function legalAcceptance(docs: LegalDoc[], now = new Date()): LegalAcceptance {
  const acceptance: LegalAcceptance = {}
  for (const doc of docs) {
    acceptance[`${doc}_version`] = LEGAL_VERSIONS[doc]
    acceptance[`${doc}_accepted_at`] = now.toISOString()
  }
  return acceptance
}

/** The documents' own pages, in any language: the consent dialog must not
 * cover the text it asks the user to read. */
export function isLegalPage(pathname: string): boolean {
  return /^\/(?:(?:es|fr|pt)\/)?(?:terms|privacy)\/?$/.test(pathname)
}

const OAUTH_PROVIDERS = ['google', 'discord']

/** An OAuth account (Google, Discord) that has not chosen its public username
 * yet: it signed up without the form, so the database gave it a placeholder.
 * Email accounts carry the name they chose at sign-up in their metadata, and
 * keep it when they later link an OAuth provider. */
export function needsUsername(user: Pick<User, 'user_metadata' | 'app_metadata'> | null | undefined): boolean {
  if (!user) return false
  const providers = (user.app_metadata?.providers ?? [user.app_metadata?.provider]) as unknown[]
  return providers.some(p => OAUTH_PROVIDERS.includes(p as string)) && typeof user.user_metadata?.username !== 'string'
}

/** Documents the user has not accepted in their current version. */
export function pendingLegalDocs(user: Pick<User, 'user_metadata'> | null | undefined): LegalDoc[] {
  if (!user) return []
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>
  return LEGAL_DOCS.filter(doc => meta[`${doc}_version`] !== LEGAL_VERSIONS[doc])
}
