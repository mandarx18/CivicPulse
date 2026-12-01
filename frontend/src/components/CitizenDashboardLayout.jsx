import { useEffect, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Camera, ClipboardList, Home, LogIn, LogOut, UserPlus } from 'lucide-react'
import { UserButton } from '@clerk/react'
import { BrandMark } from './BrandMark'
import { isClerkConfigured, useCivicAuth } from '../auth/authContext'
import { loadLocalIncidents } from '../features/citizenStore'

export function CitizenDashboardLayout({ children, issueCountOverride = null }) {
  const { isLoaded, isSignedIn, displayName, role, signOut } = useCivicAuth()
  const [storedCount, setStoredCount] = useState(() => loadLocalIncidents().length)

  useEffect(() => {
    const syncCount = () => setStoredCount(loadLocalIncidents().length)
    window.addEventListener('storage', syncCount)
    return () => window.removeEventListener('storage', syncCount)
  }, [])

  const issueCount = issueCountOverride ?? storedCount

  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link to="/" aria-label="CivicPulse AI home">
              <BrandMark />
            </Link>
            <span className="hidden rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-900 sm:inline-flex">
              Citizen Workspace
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to="/"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              Landing
            </Link>

            {isLoaded && isSignedIn ? (
              <>
                <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900 sm:inline-flex">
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
                  to="/sign-in"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  Log In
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

        {/* Two-Page Citizen Dashboard Navigation Tabs */}
        <div className="border-t border-slate-200 bg-slate-50/90">
          <nav
            aria-label="Citizen dashboard pages"
            className="mx-auto flex max-w-7xl items-center gap-2 overflow-x-auto px-4 py-2 sm:px-6 lg:px-8"
          >
            <NavLink
              to="/report"
              className={({ isActive }) =>
                `inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-colors ${
                  isActive
                    ? 'bg-navy-900 text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`
              }
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span>1. Live Camera &amp; GPS Report</span>
            </NavLink>

            <NavLink
              to="/my-issues"
              className={({ isActive }) =>
                `inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-colors ${
                  isActive
                    ? 'bg-navy-900 text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`
              }
            >
              <ClipboardList className="h-4 w-4" aria-hidden="true" />
              <span>2. Reported Issue Status</span>
              <span className="rounded-full bg-amber-500 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                {issueCount}
              </span>
            </NavLink>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">{children}</main>
    </div>
  )
}
