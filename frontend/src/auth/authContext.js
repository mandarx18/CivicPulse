import { createContext, useContext } from 'react'

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY?.trim() || ''

export const isClerkConfigured = Boolean(
  PUBLISHABLE_KEY && (PUBLISHABLE_KEY.startsWith('pk_test_') || PUBLISHABLE_KEY.startsWith('pk_live_'))
)

export const clerkPublishableKey = PUBLISHABLE_KEY

export const CivicAuthContext = createContext(null)

export function useCivicAuth() {
  const ctx = useContext(CivicAuthContext)
  if (!ctx) {
    throw new Error('useCivicAuth must be used inside AuthProvider')
  }
  return ctx
}
