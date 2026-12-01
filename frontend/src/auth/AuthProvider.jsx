import { useMemo, useState } from 'react'
import {
  ClerkProvider,
  useAuth as useClerkAuth,
  useUser as useClerkUser,
  useClerk as useClerkClient,
} from '@clerk/react'
import {
  CivicAuthContext,
  clerkPublishableKey,
  isClerkConfigured,
} from './authContext'

const ROLE_HOME = {
  citizen: '/report',
  admin: '/admin',
  worker: '/worker',
}

const VALID_ROLES = new Set(Object.keys(ROLE_HOME))

function ClerkAuthBridge({ children }) {
  const { isLoaded, isSignedIn, userId, getToken } = useClerkAuth()
  const { user } = useClerkUser()
  const { signOut } = useClerkClient()

  const value = useMemo(() => {
    const metadataRole = user?.publicMetadata?.role
    const role = VALID_ROLES.has(metadataRole) ? metadataRole : isSignedIn ? 'citizen' : null
    return {
      mode: 'clerk',
      isLoaded,
      isSignedIn: Boolean(isSignedIn),
      userId: userId || null,
      role,
      displayName:
        user?.fullName || user?.firstName || user?.primaryEmailAddress?.emailAddress || 'User',
      email: user?.primaryEmailAddress?.emailAddress || '',
      homePath: ROLE_HOME[role] || '/',
      getToken,
      signOut: () => signOut({ redirectUrl: '/' }),
      signInLocal: null,
      signUpLocal: null,
    }
  }, [isLoaded, isSignedIn, userId, user, getToken, signOut])

  return <CivicAuthContext.Provider value={value}>{children}</CivicAuthContext.Provider>
}

function LocalPreviewAuthProvider({ children }) {
  const [session, setSession] = useState(() => {
    try {
      const saved = sessionStorage.getItem('civicpulse_preview_session')
      return saved ? JSON.parse(saved) : null
    } catch {
      return null
    }
  })

  const value = useMemo(() => {
    const persist = (next) => {
      setSession(next)
      try {
        if (next) {
          sessionStorage.setItem('civicpulse_preview_session', JSON.stringify(next))
        } else {
          sessionStorage.removeItem('civicpulse_preview_session')
        }
      } catch {
        // Ignore storage errors in restricted environments
      }
    }

    return {
      mode: 'local-preview',
      isLoaded: true,
      isSignedIn: Boolean(session),
      userId: session?.userId || null,
      role: session?.role || 'citizen',
      displayName: session?.displayName || '',
      email: session?.email || '',
      homePath: ROLE_HOME[session?.role] || '/report',
      getToken: async () => null,
      signOut: async () => persist(null),
      signInLocal: ({ email, role = 'citizen', displayName }) => {
        const cleanName = displayName?.trim() || email.split('@')[0] || 'Civic User'
        persist({
          userId: `preview_${role}`,
          email,
          role,
          displayName: cleanName,
        })
      },
      signUpLocal: ({ email, displayName, role = 'citizen' }) => {
        persist({
          userId: `preview_${Date.now()}`,
          email,
          role,
          displayName: displayName?.trim() || email.split('@')[0] || 'New Citizen',
        })
      },
    }
  }, [session])

  return <CivicAuthContext.Provider value={value}>{children}</CivicAuthContext.Provider>
}

/**
 * Provides Clerk authentication when VITE_CLERK_PUBLISHABLE_KEY is configured,
 * and falls back to a safe local preview auth session when running without keys.
 */
export function AuthProvider({ children }) {
  if (isClerkConfigured) {
    return (
      <ClerkProvider publishableKey={clerkPublishableKey} afterSignOutUrl="/">
        <ClerkAuthBridge>{children}</ClerkAuthBridge>
      </ClerkProvider>
    )
  }

  return <LocalPreviewAuthProvider>{children}</LocalPreviewAuthProvider>
}
