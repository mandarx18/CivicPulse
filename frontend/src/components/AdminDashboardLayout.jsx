import { Link, NavLink } from 'react-router-dom'
import { Building2, ClipboardList, Home, LogIn, LogOut, Shield, UserPlus, Users } from 'lucide-react'
import { UserButton } from '@clerk/react'
import { BrandMark } from './BrandMark'
import { isClerkConfigured, useCivicAuth } from '../auth/authContext'

export function AdminDashboardLayout({
  children,
  issueCount = null,
  workerCount = null,
  wardCount = null,
}) {
  const { isLoaded, isSignedIn, displayName, role, signOut } = useCivicAuth()

  return (
    <div className="min-h-screen bg-slate-50 pb-[env(safe-area-inset-bottom)] text-slate-950">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6 sm:py-3 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link to="/" aria-label="CivicPulse AI home" className="shrink-0">
              <BrandMark />
            </Link>
            <span className="hidden items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900 md:inline-flex">
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              Ward Officer / Admin Console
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
                <span className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-navy-900 md:inline-flex">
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
                  to="/sign-in?role=officer"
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

        {/* Admin Navigation Bar */}
        <div className="border-t border-slate-200 bg-slate-50/90">
          <nav
            aria-label="Admin dashboard pages"
            className="mx-auto grid max-w-7xl grid-cols-3 gap-1.5 px-2.5 py-2 sm:flex sm:items-center sm:gap-2 sm:px-6 lg:px-8"
          >
            <NavLink
              to="/admin"
              end
              className={({ isActive }) =>
                `inline-flex min-h-[44px] items-center justify-center gap-1 rounded-lg px-2 py-2 text-[11px] font-bold transition-colors sm:justify-start sm:gap-1.5 sm:px-4 sm:text-sm ${
                  isActive
                    ? 'bg-navy-900 text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`
              }
            >
              <ClipboardList className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate sm:hidden">Issues</span>
              <span className="hidden sm:inline">1. All Citizen Issues &amp; Triage</span>
              {issueCount !== null && (
                <span className="shrink-0 rounded-full bg-amber-500 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white sm:px-2 sm:text-[11px]">
                  {issueCount}
                </span>
              )}
            </NavLink>

            <NavLink
              to="/admin/workers"
              className={({ isActive }) =>
                `inline-flex min-h-[44px] items-center justify-center gap-1 rounded-lg px-2 py-2 text-[11px] font-bold transition-colors sm:justify-start sm:gap-1.5 sm:px-4 sm:text-sm ${
                  isActive
                    ? 'bg-navy-900 text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`
              }
            >
              <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate sm:hidden">Workers</span>
              <span className="hidden sm:inline">2. Workers &amp; Issue Assignment</span>
              {workerCount !== null && (
                <span className="shrink-0 rounded-full bg-emerald-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white sm:px-2 sm:text-[11px]">
                  {workerCount}
                </span>
              )}
            </NavLink>

            <NavLink
              to="/admin/ward-info"
              className={({ isActive }) =>
                `inline-flex min-h-[44px] items-center justify-center gap-1 rounded-lg px-2 py-2 text-[11px] font-bold transition-colors sm:justify-start sm:gap-1.5 sm:px-4 sm:text-sm ${
                  isActive
                    ? 'bg-navy-900 text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`
              }
            >
              <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate sm:hidden">Wards</span>
              <span className="hidden sm:inline">3. Ward Info</span>
              {wardCount !== null && (
                <span className="shrink-0 rounded-full bg-civic-blue px-1.5 py-0.5 font-mono text-[10px] font-bold text-white sm:px-2 sm:text-[11px]">
                  {wardCount}
                </span>
              )}
            </NavLink>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-3 py-5 sm:px-6 sm:py-8 lg:px-8">{children}</main>
    </div>
  )
}
