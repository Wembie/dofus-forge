// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@/test/i18n.ts'
import { Turnstile } from '../Turnstile.tsx'

const script = () => document.querySelector<HTMLScriptElement>('script[src*="turnstile"]')
// jsdom never fetches the script: the test fires its events by hand.
beforeEach(() => { delete window.turnstile })
afterEach(() => { cleanup(); delete window.turnstile })

// First: a script that loaded once stays loaded for the rest of the page.
it('treats a blocked, empty script as a failed load', async () => {
  render(<Turnstile onVerify={() => {}} />)
  fireEvent.load(script()!)
  expect(await screen.findByRole('alert')).toBeTruthy()
})

it('says the check did not load and loads it again on retry', async () => {
  const onVerify = vi.fn()
  render(<Turnstile onVerify={onVerify} />)
  const first = script()!
  fireEvent.error(first)
  expect((await screen.findByRole('alert')).textContent).toContain('auth_captcha_load_failed')
  expect(script()).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'explore_retry' }))
  expect(screen.queryByRole('alert')).toBeNull()
  expect(script()).not.toBe(first)
  const renderWidget = vi.fn((_el: HTMLElement, options: { callback: (token: string) => void }) => { options.callback('token'); return 'w1' })
  window.turnstile = { render: renderWidget, reset: vi.fn(), remove: vi.fn() }
  fireEvent.load(script()!)
  await vi.waitFor(() => expect(onVerify).toHaveBeenCalledWith('token'))
})
