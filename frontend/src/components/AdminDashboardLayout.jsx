import { Link, NavLink } from 'react-router-dom'
import { Building2, ClipboardList, Home, LogIn, LogOut, Shield, UserPlus, Users } from 'lucide-react'
import { UserButton } from '@clerk/react'
import { CivicLogoMark } from './CitizenDashboardLayout'
import { isClerkConfigured, useCivicAuth } from '../auth/authContext'
import '../styles/citizen-landing.css'

export function AdminDashboardLayout({
  children,
  issueCount = null,
  workerCount = null,
  wardCount = null,
}) {
  const { isLoaded, isSignedIn, displayName, role, signOut } = useCivicAuth()

  return (
    <div className="cp-citizen cp-portal pb-[env(safe-area-inset-bottom)]">
      <header className="cp-cnav">
        <div className="mx-auto flex max-w-[1220px] items-center justify-between gap-2 px-3 py-2 sm:gap-3 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link to="/" aria-label="CivicPulse AI home" className="min-w-0 shrink">
              <CivicLogoMark />
            </Link>
            <span className="hidden items-center gap-1.5 rounded-md border border-[#0E1116] bg-[#FFD60A] px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0E1116] md:inline-flex">
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              Ward Officer / Admin Console
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <Link to="/" aria-label="Landing page" className="cp-btn g sm">
              <Home className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Landing</span>
            </Link>

            {isLoaded && isSignedIn ? (
              <>
                <span className="hidden items-center gap-1.5 rounded-full border-[1.5px] border-[#0E1116] bg-[#E6F7EC] px-3 py-1 font-mono text-[11.5px] font-semibold text-[#0F7A38] md:inline-flex">
                  <span className="h-2 w-2 rounded-full bg-[#15A34A]" aria-hidden="true" />
                  {displayName} ({role})
                </span>
                {isClerkConfigured ? (
                  <UserButton />
                ) : (
                  <button
                    type="button"
                    onClick={signOut}
                    aria-label="Sign out"
                    className="cp-btn g sm"
                  >
                    <LogOut className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Sign Out</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <Link to="/sign-in?role=officer" className="cp-btn g sm">
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Log In</span>
                </Link>
                <Link to="/sign-up" className="cp-btn p sm">
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign Up</span>
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Admin Navigation Bar matching Citizen Tabs */}
        <div className="cp-tabbar">
          <nav
            aria-label="Admin dashboard pages"
            className="mx-auto grid max-w-[1220px] grid-cols-3 gap-1.5 px-2.5 py-2 sm:flex sm:items-center sm:gap-2.5 sm:px-6 sm:py-2.5"
          >
            <NavLink
              to="/admin"
              end
              className={({ isActive }) => `cp-tab ${isActive ? 'is-active' : ''}`}
            >
              <ClipboardList className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate sm:hidden">Issues</span>
              <span className="hidden sm:inline">1. All Citizen Issues &amp; Triage</span>
              {issueCount !== null && (
                <span className="shrink-0 rounded-full border border-[#0E1116] bg-[#0E1116] px-2 py-0.5 font-mono text-[11px] font-bold text-[#FFD60A]">
                  {issueCount}
                </span>
              )}
            </NavLink>

            <NavLink
              to="/admin/workers"
              className={({ isActive }) => `cp-tab ${isActive ? 'is-active' : ''}`}
            >
              <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate sm:hidden">Workers</span>
              <span className="hidden sm:inline">2. Workers &amp; Issue Assignment</span>
              {workerCount !== null && (
                <span className="shrink-0 rounded-full border border-[#0E1116] bg-[#0E1116] px-2 py-0.5 font-mono text-[11px] font-bold text-[#FFD60A]">
                  {workerCount}
                </span>
              )}
            </NavLink>

            <NavLink
              to="/admin/ward-info"
              className={({ isActive }) => `cp-tab ${isActive ? 'is-active' : ''}`}
            >
              <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate sm:hidden">Wards</span>
              <span className="hidden sm:inline">3. Ward Info</span>
              {wardCount !== null && (
                <span className="shrink-0 rounded-full border border-[#0E1116] bg-[#0E1116] px-2 py-0.5 font-mono text-[11px] font-bold text-[#FFD60A]">
                  {wardCount}
                </span>
              )}
            </NavLink>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1220px] px-3 py-4 sm:px-6 sm:py-8">{children}</main>
    </div>
  )
}
