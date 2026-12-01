import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { SignIn, SignUp } from '@clerk/react'
import { ArrowLeft, Info, LogIn, ShieldCheck, UserPlus } from 'lucide-react'
import { BrandMark } from '../components/BrandMark'
import { isClerkConfigured, useCivicAuth } from '../auth/authContext'

function AuthShell({ title, subtitle, alternateText, alternateLabel, alternateTo, children }) {
  return (
    <div className="civic-grid-bg flex min-h-screen flex-col bg-slate-50 pb-[env(safe-area-inset-bottom)]">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-3 sm:px-6 sm:py-3.5">
          <Link to="/" aria-label="Return to CivicPulse AI landing page" className="min-w-0 shrink">
            <BrandMark />
          </Link>
          <Link
            to="/"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-navy-900 transition-colors hover:bg-slate-50 sm:gap-2 sm:px-3.5 sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Home</span>
            <span className="hidden sm:inline">Back to Home</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-6 sm:px-6 sm:py-10">
        <div className="mb-6 text-center">
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-navy-900 sm:text-3xl">
            {title}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">{subtitle}</p>
        </div>

        {children}

        <p className="mt-6 text-center text-sm text-slate-600">
          {alternateText}{' '}
          <Link
            to={alternateTo}
            className="inline-block py-1 font-bold text-civic-blue underline-offset-4 hover:underline"
          >
            {alternateLabel}
          </Link>
        </p>
      </main>
    </div>
  )
}

export function SignInPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const auth = useCivicAuth()
  const { signInLocal } = auth

  const initialRole = ['citizen', 'admin', 'worker'].includes(searchParams.get('role'))
    ? searchParams.get('role')
    : 'citizen'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState(initialRole)
  const [error, setError] = useState('')

  if (auth.isLoaded && auth.isSignedIn) {
    return <Navigate to={auth.homePath} replace />
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid email address.')
      return
    }
    if (!password) {
      setError('Enter your password.')
      return
    }
    setError('')
    signInLocal({ email: email.trim(), role })
    const targets = { citizen: '/report', admin: '/admin', worker: '/worker' }
    navigate(targets[role] || '/report')
  }

  return (
    <AuthShell
      title="Log in to CivicPulse AI"
      subtitle="Access your citizen tracking, ward officer queue, or field crew workspace."
      alternateText="New citizen reporter?"
      alternateLabel="Create an account"
      alternateTo="/sign-up"
    >
      {isClerkConfigured ? (
        <div className="flex w-full max-w-full justify-center overflow-x-hidden">
          <SignIn
            routing="path"
            path="/sign-in"
            signUpUrl="/sign-up"
            fallbackRedirectUrl="/sign-in"
            appearance={{
              variables: {
                colorPrimary: '#0F172A',
                colorText: '#020617',
                borderRadius: '0.75rem',
              },
              elements: {
                rootBox: 'w-full max-w-full',
                cardBox: 'w-full max-w-full',
                card: 'w-full max-w-full shadow-sm',
              },
            }}
          />
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-xs text-sky-950">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-civic-blue" aria-hidden="true" />
            <div>
              <strong className="font-bold">Local Preview Mode:</strong> Set{' '}
              <code className="font-mono">VITE_CLERK_PUBLISHABLE_KEY</code> in{' '}
              <code className="font-mono">.env</code> at the repository root to render live Clerk Sign In.
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900"
              >
                {error}
              </div>
            )}

            <div>
              <label htmlFor="signin-email" className="block text-sm font-semibold text-navy-900">
                Email address
              </label>
              <input
                id="signin-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="citizen@civicpulse.local"
                className="mt-1.5 block min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-950 placeholder:text-slate-400"
              />
            </div>

            <div>
              <label htmlFor="signin-password" className="block text-sm font-semibold text-navy-900">
                Password
              </label>
              <input
                id="signin-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 block min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-950 placeholder:text-slate-400"
              />
            </div>

            <div>
              <span className="block text-sm font-semibold text-navy-900">Preview account role</span>
              <div className="mt-1.5 grid grid-cols-3 gap-2" role="group" aria-label="Preview role">
                {[
                  { id: 'citizen', label: 'Citizen' },
                  { id: 'admin', label: 'Admin' },
                  { id: 'worker', label: 'Worker' },
                ].map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={role === option.id}
                    onClick={() => setRole(option.id)}
                    className={`min-h-[40px] cursor-pointer rounded-lg border px-2 py-1.5 text-xs font-bold transition-colors ${
                      role === option.id
                        ? 'border-navy-900 bg-navy-900 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                In production, admin and worker roles are assigned server-side—never on client signup.
              </p>
            </div>

            <button
              type="submit"
              className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-navy-800"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Log In
            </button>
          </form>
        </div>
      )}
    </AuthShell>
  )
}

export function SignUpPage() {
  const navigate = useNavigate()
  const auth = useCivicAuth()
  const { signUpLocal } = auth

  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  if (auth.isLoaded && auth.isSignedIn) {
    return <Navigate to={auth.homePath} replace />
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    if (!displayName.trim()) {
      setError('Enter your display name.')
      return
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid email address.')
      return
    }
    if (password.length < 8) {
      setError('Use a password of at least 8 characters.')
      return
    }
    setError('')
    signUpLocal({ displayName: displayName.trim(), email: email.trim(), role: 'citizen' })
    navigate('/report')
  }

  return (
    <AuthShell
      title="Sign up for CivicPulse AI"
      subtitle="Create a citizen account to report civic issues, confirm duplicates, and track repairs."
      alternateText="Already have an account?"
      alternateLabel="Log in"
      alternateTo="/sign-in"
    >
      {isClerkConfigured ? (
        <div className="flex w-full max-w-full justify-center overflow-x-hidden">
          <SignUp
            routing="path"
            path="/sign-up"
            signInUrl="/sign-in"
            fallbackRedirectUrl="/sign-up"
            appearance={{
              variables: {
                colorPrimary: '#0F172A',
                colorText: '#020617',
                borderRadius: '0.75rem',
              },
              elements: {
                rootBox: 'w-full max-w-full',
                cardBox: 'w-full max-w-full',
                card: 'w-full max-w-full shadow-sm',
              },
            }}
          />
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <div>
              <strong className="font-bold">Citizen Role Provisioning:</strong> Self-service sign-ups
              provision as <code className="font-mono">citizen</code> only. Set{' '}
              <code className="font-mono">VITE_CLERK_PUBLISHABLE_KEY</code> for live Clerk Sign Up.
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900"
              >
                {error}
              </div>
            )}

            <div>
              <label htmlFor="signup-name" className="block text-sm font-semibold text-navy-900">
                Full name
              </label>
              <input
                id="signup-name"
                name="name"
                type="text"
                autoComplete="name"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Aarav Sharma"
                className="mt-1.5 block min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-950 placeholder:text-slate-400"
              />
            </div>

            <div>
              <label htmlFor="signup-email" className="block text-sm font-semibold text-navy-900">
                Email address
              </label>
              <input
                id="signup-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 block min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-950 placeholder:text-slate-400"
              />
            </div>

            <div>
              <label htmlFor="signup-password" className="block text-sm font-semibold text-navy-900">
                Password
              </label>
              <input
                id="signup-password"
                name="password"
                type="password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="mt-1.5 block min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-950 placeholder:text-slate-400"
              />
            </div>

            <button
              type="submit"
              className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-navy-800"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Create Citizen Account
            </button>
          </form>
        </div>
      )}
    </AuthShell>
  )
}
