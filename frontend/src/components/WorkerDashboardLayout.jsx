import { Link } from 'react-router-dom'
import { ArrowLeft, HardHat, Home, LogIn, LogOut, UserPlus } from 'lucide-react'
import { UserButton } from '@clerk/react'
import { BrandMark } from './BrandMark'
import { isClerkConfigured, useCivicAuth } from '../auth/authContext'

export function WorkerDashboardLayout({ children, showBackToQueue = false, taskCount = null }) {
  const { isLoaded, isSignedIn, displayName, role, signOut } = useCivicAuth()

  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link to="/" aria-label="CivicPulse AI home">
              <BrandMark />
            </Link>
            <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900 sm:inline-flex">
              <HardHat className="h-3.5 w-3.5" aria-hidden="true" />
              Field Worker Portal
              {taskCount !== null && (
                <span className="ml-1 rounded-full bg-navy-900 px-1.5 py-0.5 font-mono text-[10px] text-white">
                  {taskCount}
                </span>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {showBackToQueue && (
              <Link
                to="/worker"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-navy-900 bg-white px-3 py-1.5 text-xs font-bold text-navy-900 hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Assigned Queue
              </Link>
            )}

            <Link
              to="/"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              Landing
            </Link>

            {isLoaded && isSignedIn ? (
              <>
                <span className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-navy-900 sm:inline-flex">
                  <span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />
                  {displayName} ({role})
                </span>
                {isClerkConfigured ? (
                  <UserButton />
                ) : (
                  <button
                    type="button"
                    onClick={signOut}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    Sign Out
                  </button>
                )}
              </>
            ) : (
              <>
                <Link
                  to="/sign-in?role=worker"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  Worker Log In
                </Link>
                <Link
                  to="/sign-up"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign Up
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">{children}</main>
    </div>
  )
}
