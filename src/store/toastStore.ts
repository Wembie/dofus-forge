import { create } from 'zustand'

export type ToastAction = { label: string; onRun: () => void }
export type Toast = { id: string; message: string; icon: string; action?: ToastAction }
export type ToastOptions = { action?: ToastAction }

// A toast with an action stays longer so there is time to reach its button.
export const TOAST_MS        = 2800
export const ACTION_TOAST_MS = 8000

type ToastStore = {
  toasts:      Toast[]
  addToast:    (message: string, icon?: string, options?: ToastOptions) => string
  removeToast: (id: string) => void
}

export const useToastStore = create<ToastStore>(set => ({
  toasts: [],
  addToast: (message, icon = '✓', options = {}) => {
    const id = Math.random().toString(36).slice(2)
    const { action } = options
    set(s => ({ toasts: [...s.toasts, { id, message, icon, ...(action ? { action } : {}) }] }))
    setTimeout(() => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })), action ? ACTION_TOAST_MS : TOAST_MS)
    return id
  },
  removeToast: (id) => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })),
}))
