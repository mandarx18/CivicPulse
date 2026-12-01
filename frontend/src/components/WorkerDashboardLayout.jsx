import { Link, NavLink } from 'react-router-dom'
import { ArrowLeft, ClipboardList, HardHat, Home, LogIn, LogOut, UserPlus } from 'lucide-react'
import { UserButton } from '@clerk/react'
import { CivicLogoMark } from './CitizenDashboardLayout'
import { isClerkConfigured, useCivicAuth } from '../auth/authContext'
import '../styles/citizen-landing.css'

export function WorkerDashboardLayout({ children, showBackToQueue = false, taskCount = null }) {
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
              <HardHat className="h-3.5 w-3.5" aria-hidden="true" />
              Field Worker Portal
              {taskCount !== null && (
                <span className="ml-1 rounded-full border border-[#0E1116] bg-[#0E1116] px-1.5 py-0.5 font-mono text-[10px] text-[#FFD60A]">
                  {taskCount}
                </span>
              )}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {showBackToQueue && (
              <Link to="/worker" className="cp-btn g sm">
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Queue</span>
              </Link>
            )}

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
                <Link to="/sign-in?role=worker" className="cp-btn g sm">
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

        <div className="cp-tabbar">
          <nav
            aria-label="Field worker pages"
            className="mx-auto flex max-w-[1220px] items-center gap-2 px-3 py-2 sm:px-6 sm:py-2.5"
          >
            <NavLink
              to="/worker"
              className={({ isActive }) => `cp-tab ${isActive ? 'is-active' : ''}`}
            >
              <ClipboardList className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Assigned Issue Queue &amp; Field Proof</span>
              {taskCount !== null && (
                <span className="shrink-0 rounded-full border border-[#0E1116] bg-[#0E1116] px-2 py-0.5 font-mono text-[11px] font-bold text-[#FFD60A]">
                  {taskCount}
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
