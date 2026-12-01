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
    <div className="min-h-screen bg-slate-50 pb-[env(safe-area-inset-bottom)] text-slate-950">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6 sm:py-3 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link to="/" aria-label="CivicPulse AI home" className="shrink-0">
              <BrandMark />
            </Link>
            <span className="hidden rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-900 md:inline-flex">
              Citizen Workspace
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <Link
              to="/"
              aria-label="Landing page"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 sm:px-3"
            >
              <Home className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Landing</span>
            </Link>

            {isLoaded && isSignedIn ? (
              <>
                <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900 md:inline-flex">
                  <span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />
                  {displayName} ({role})
                </span>
                {isClerkConfigured ? (
                  <UserButton />
                ) : (
                  <button
                    type="button"
                    onClick={signOut}
                    aria-label="Sign out"
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 sm:px-3"
                  >
                    <LogOut className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Sign Out</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <Link
                  to="/sign-in"
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50 sm:px-3"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Log In</span>
                </Link>
                <Link
                  to="/sign-up"
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-navy-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-navy-800 sm:px-3"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign Up</span>
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Two-Page Citizen Dashboard Navigation Tabs (equal-width 2-col on mobile) */}
        <div className="border-t border-slate-200 bg-slate-50/90">
          <nav
            aria-label="Citizen dashboard pages"
            className="mx-auto grid max-w-7xl grid-cols-2 gap-2 px-3 py-2 sm:flex sm:items-center sm:px-6 lg:px-8"
          >
            <NavLink
              to="/report"
              className={({ isActive }) =>
                `inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition-colors sm:justify-start sm:px-4 sm:text-sm ${
                  isActive
                    ? 'bg-navy-900 text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`
              }
            >
              <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate sm:hidden">1. Live Report</span>
              <span className="hidden sm:inline">1. Live Camera &amp; GPS Report</span>
            </NavLink>

            <NavLink
              to="/my-issues"
              className={({ isActive }) =>
                `inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition-colors sm:justify-start sm:px-4 sm:text-sm ${
                  isActive
                    ? 'bg-navy-900 text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`
              }
            >
              <ClipboardList className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate sm:hidden">2. Status</span>
              <span className="hidden sm:inline">2. Reported Issue Status</span>
              <span className="shrink-0 rounded-full bg-amber-500 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                {issueCount}
              </span>
            </NavLink>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-3 py-5 sm:px-6 sm:py-8 lg:px-8">{children}</main>
    </div>
  )
}
