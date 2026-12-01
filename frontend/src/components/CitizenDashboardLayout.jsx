import { useEffect, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Camera, ClipboardList, Home, LogIn, LogOut, UserPlus } from 'lucide-react'
import { UserButton } from '@clerk/react'
import { isClerkConfigured, useCivicAuth } from '../auth/authContext'
import { loadLocalIncidents } from '../features/citizenStore'
import '../styles/citizen-landing.css'

export function CivicLogoMark() {
  return (
    <span className="cp-logo">
      <i>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 12h4l2-6 4 12 2-6h6" />
        </svg>
      </i>
      <span>
        CivicPulse AI
        <small>MUNICIPAL TRIAGE &amp; PROOF</small>
      </span>
    </span>
  )
}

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
    <div className="cp-citizen pb-[env(safe-area-inset-bottom)]">
      {/* Top Bar styled like Landing Page */}
      <header className="cp-cnav">
        <div className="mx-auto flex max-w-[1220px] items-center justify-between gap-2 px-3 py-2 sm:gap-3 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link to="/" aria-label="CivicPulse AI home" className="min-w-0 shrink">
              <CivicLogoMark />
            </Link>
            <span className="hidden items-center gap-1.5 rounded-md border border-[#0E1116] bg-[#FFD60A] px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0E1116] md:inline-flex">
              Citizen Portal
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
                <Link to="/sign-in" className="cp-btn g sm">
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

        {/* Two-Page Citizen Dashboard Navigation Tabs */}
        <div className="cp-tabbar">
          <nav
            aria-label="Citizen dashboard pages"
            className="mx-auto grid max-w-[1220px] grid-cols-2 gap-2 px-3 py-2 sm:flex sm:items-center sm:gap-2.5 sm:px-6 sm:py-2.5"
          >
            <NavLink
              to="/report"
              className={({ isActive }) => `cp-tab ${isActive ? 'is-active' : ''}`}
            >
              <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate sm:hidden">1. Live Report</span>
              <span className="hidden sm:inline">1. Live Camera &amp; GPS Report</span>
            </NavLink>

            <NavLink
              to="/my-issues"
              className={({ isActive }) => `cp-tab ${isActive ? 'is-active' : ''}`}
            >
              <ClipboardList className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate sm:hidden">2. Status</span>
              <span className="hidden sm:inline">2. Reported Issue Status</span>
              <span className="shrink-0 rounded-full border border-[#0E1116] bg-[#0E1116] px-2 py-0.5 font-mono text-[11px] font-bold text-[#FFD60A]">
                {issueCount}
              </span>
            </NavLink>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1220px] px-3 py-4 sm:px-6 sm:py-8">{children}</main>
    </div>
  )
}
