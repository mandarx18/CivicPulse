import { Link } from 'react-router-dom'
import { BrandMark } from './BrandMark'

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-slate-950 text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-start">
          <div className="max-w-md">
            <BrandMark inverted />
            <p className="mt-4 text-sm leading-relaxed text-slate-400">
              Team <strong className="text-white">Code Breakers</strong> · ID{' '}
              <span className="font-mono text-slate-200">26NGB20015</span> · Next Gen Buildathon
              Chapter 2 (Domain 02).
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              Prototype workflow built with React, Tailwind CSS, Clerk Auth, Flask REST API, local
              CLIP + pHash, and Supabase PostgreSQL/Storage.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">Access</h4>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <Link to="/sign-in" className="hover:text-white">
                    Log In
                  </Link>
                </li>
                <li>
                  <Link to="/sign-up" className="hover:text-white">
                    Sign Up
                  </Link>
                </li>
                <li>
                  <Link to="/report" className="hover:text-white">
                    Report Issue
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">Overview</h4>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <a href="#problem" className="hover:text-white">
                    Intake &amp; Grouping
                  </a>
                </li>
                <li>
                  <a href="#workflow" className="hover:text-white">
                    6-Step Loop
                  </a>
                </li>
                <li>
                  <a href="#roles" className="hover:text-white">
                    Role Portals
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">Workspaces</h4>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <Link to="/my-issues" className="hover:text-white">
                    My Issues
                  </Link>
                </li>
                <li>
                  <Link to="/admin" className="hover:text-white">
                    Officer Queue
                  </Link>
                </li>
                <li>
                  <Link to="/worker" className="hover:text-white">
                    Worker Tasks
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-slate-800 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>© 2026 CivicPulse AI · Code Breakers. All interactive landing previews use PRD rules.</p>
          <p>No public exposure of reporter identity or private coordinates.</p>
        </div>
      </div>
    </footer>
  )
}
