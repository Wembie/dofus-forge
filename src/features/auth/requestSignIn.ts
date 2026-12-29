/** Opens the sign-in window from anywhere (the header's AuthButton listens). */
export const SIGN_IN_EVENT = 'dofus-forge:sign-in'

/** What the open build is waiting on: the access window names it above the form. */
export type SignInReason = 'publish' | 'save'

export type SignInDetail = { mode?: 'signin' | 'signup'; reason?: SignInReason }

export function requestSignIn() {
  window.dispatchEvent(new Event(SIGN_IN_EVENT))
}

/** Same window, opened on "Create account" instead of "Sign in". */
export function requestSignUp() {
  window.dispatchEvent(new CustomEvent<SignInDetail>(SIGN_IN_EVENT, { detail: { mode: 'signup' } }))
}

/** The window opened for the build in the planner, saying what needs the account. */
export function requestAccessFor(reason: SignInReason, mode: 'signin' | 'signup' = 'signin') {
  window.dispatchEvent(new CustomEvent<SignInDetail>(SIGN_IN_EVENT, { detail: { mode, reason } }))
}
