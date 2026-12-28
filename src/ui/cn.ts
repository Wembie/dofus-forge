import { clsx, type ClassValue } from 'clsx'

// Joins class names. No tailwind-merge (~8 kB brotli on every page that opens
// a window): no caller passes a class that overrides one of the base classes.
export function cn(...inputs: ClassValue[]) {
  return clsx(inputs)
}
