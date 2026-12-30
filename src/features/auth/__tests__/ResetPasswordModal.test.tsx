// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { ResetPasswordModal } from '../ResetPasswordModal.tsx'

const original = useAuthStore.getState()
afterEach(() => { cleanup(); useAuthStore.setState(original) })

it('confirms the new password after a reset link, and closes when asked', async () => {
  const updatePassword = vi.fn(async () => { useAuthStore.setState({ passwordRecovery: false }); return { error: null } })
  useAuthStore.setState({ passwordRecovery: true, updatePassword })
  render(<ResetPasswordModal />)
  fireEvent.change(await screen.findByLabelText('auth_new_password'), { target: { value: 'Forge2026!' } })
  fireEvent.change(screen.getByLabelText('auth_confirm_password'), { target: { value: 'Forge2026!' } })
  fireEvent.click(screen.getByRole('button', { name: 'auth_reset_btn' }))
  await waitFor(() => expect(useAuthStore.getState().passwordRecovery).toBe(false))
  // Past the window's exit animation, which used to take the message with it.
  await new Promise(r => setTimeout(r, 400))
  expect(screen.getByText('auth_password_updated_subtitle')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'auth_continue' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})
