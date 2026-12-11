// Mirrors the existing account constraint and Auth form password minimum.
export const USERNAME_PATTERN = '[a-z0-9_-]{3,30}'
export const USERNAME_RE = new RegExp(`^${USERNAME_PATTERN}$`)
export const PASSWORD_MIN_LENGTH = 6

// Supabase Auth's password policy (lower, upper, digits and symbols): checked here first so the
// form can show what is missing, live and translated, instead of the server's English error
export const PASSWORD_SYMBOLS = '!@#$%^&*()_+-=[]{};\'\\:"|<>?,./`~'
export const PASSWORD_RULES = ['length', 'lower', 'upper', 'digit', 'symbol'] as const
export type PasswordRule = typeof PASSWORD_RULES[number]
const RULE_TESTS: Record<PasswordRule, (password: string) => boolean> = {
  length: p => p.length >= PASSWORD_MIN_LENGTH,
  lower: p => /[a-z]/.test(p),
  upper: p => /[A-Z]/.test(p),
  digit: p => /[0-9]/.test(p),
  symbol: p => [...p].some(c => PASSWORD_SYMBOLS.includes(c)),
}
/** Rules the password still misses, in display order. */
export function passwordGaps(password: string): PasswordRule[] {
  return PASSWORD_RULES.filter(rule => !RULE_TESTS[rule](password))
}
