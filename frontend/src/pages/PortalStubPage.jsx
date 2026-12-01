import { Link } from 'react-router-dom'
import { ArrowLeft, LogIn, UserPlus } from 'lucide-react'
import { Navbar } from '../components/Navbar'
import { useCivicAuth } from '../auth/authContext'

export function PortalStubPage({ title, routePath, requiredRole, summary }) {
  const { isSignedIn, role, displayName } = useCivicAuth()

  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
      <Navbar />
      <main className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xs">
          <p className="font-mono text-xs font-bold uppercase tracking-wider text-civic-blue">
            Route {routePath} · Role: {requiredRole}
          </p>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-navy-900">{title}</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">{summary}</p>

          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
            {isSignedIn ? (
              <span>
                Signed in as <strong className="text-navy-900">{displayName}</strong> with role{' '}
                <code className="font-mono font-bold text-navy-900">{role}</code>. Connect the Flask
                REST API (<code className="font-mono">VITE_API_BASE_URL</code>) to activate live
                incident queries and mutations on this route.
              </span>
            ) : (
              <span>
                You are currently viewing this route unauthenticated. Sign up or log in to obtain a
                session before sending requests to the Flask API.
              </span>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Landing Page
            </Link>
            {!isSignedIn && (
              <>
                <Link
                  to="/sign-in"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-slate-50"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  Log In
                </Link>
                <Link
                  to="/sign-up"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  Sign Up
                </Link>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
