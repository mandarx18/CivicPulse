import { useState } from 'react'
import { Link } from 'react-router-dom'
import { LogIn, Menu, UserPlus, X, ArrowRight, LogOut } from 'lucide-react'
import { UserButton } from '@clerk/react'
import { BrandMark } from './BrandMark'
import { isClerkConfigured, useCivicAuth } from '../auth/authContext'

const NAV_LINKS = [
  { href: '#problem', label: 'Intake & Grouping' },
  { href: '#workflow', label: '6-Step Loop' },
  { href: '#roles', label: 'Portals' },
  { href: '#architecture', label: 'Security & AI' },
]

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { isLoaded, isSignedIn, displayName, role, homePath, signOut } = useCivicAuth()

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-navy-900 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="rounded-lg focus-visible:outline-offset-4"
          aria-label="CivicPulse AI home"
        >
          <BrandMark />
        </Link>

        <nav className="hidden items-center gap-7 lg:flex" aria-label="Primary navigation">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-semibold text-slate-700 transition-colors hover:text-navy-900"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {isLoaded && isSignedIn ? (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-navy-900 capitalize">
                <span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />
                {role}
              </span>
              <Link
                to={homePath}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-navy-800"
              >
                Open Portal
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              {isClerkConfigured ? (
                <UserButton />
              ) : (
                <button
                  type="button"
                  onClick={signOut}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Sign Out ({displayName})</span>
                </button>
              )}
            </>
          ) : (
            <>
              <Link
                to="/sign-in"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-navy-900 transition-colors hover:border-navy-900 hover:bg-slate-50"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                Log In
              </Link>
              <Link
                to="/sign-up"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-navy-800"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Sign Up
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          {isLoaded && isSignedIn && isClerkConfigured && <UserButton />}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-panel"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white text-navy-900"
          >
            {mobileOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div
          id="mobile-nav-panel"
          className="border-t border-slate-200 bg-white px-4 pb-5 pt-4 md:hidden"
        >
          <nav className="flex flex-col gap-2" aria-label="Mobile navigation">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2.5 text-base font-semibold text-slate-800 hover:bg-slate-100"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="mt-4 flex flex-col gap-2.5 border-t border-slate-200 pt-4">
            {isLoaded && isSignedIn ? (
              <>
                <Link
                  to={homePath}
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white"
                >
                  Open {role} Portal
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                {!isClerkConfigured && (
                  <button
                    type="button"
                    onClick={() => {
                      signOut()
                      setMobileOpen(false)
                    }}
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Sign Out
                  </button>
                )}
              </>
            ) : (
              <>
                <Link
                  to="/sign-in"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-navy-900"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  Log In
                </Link>
                <Link
                  to="/sign-up"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  Sign Up
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
