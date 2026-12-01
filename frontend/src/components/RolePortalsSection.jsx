import { Link } from 'react-router-dom'
import { ArrowRight, HardHat, LogIn, Shield, UserCheck, UserPlus } from 'lucide-react'
import { useCivicAuth } from '../auth/authContext'

const ROLES = [
  {
    id: 'citizen',
    title: 'Citizen Portal',
    badge: 'Self-Service Sign Up',
    icon: UserCheck,
    accent: 'border-sky-200 bg-sky-50 text-sky-900',
    description:
      'Report potholes, overflowing bins, illegal dumping, or waterlogging with photo and GPS. Confirm duplicate candidates, track incident timelines, and verify completed repairs.',
    capabilities: [
      'Guided photo intake & manual pin fallback',
      'Duplicate candidate review before creating new tickets',
      'Live status timeline & post-closure repair feedback',
    ],
    route: '/report',
    primaryCta: 'Sign Up as Citizen',
    secondaryCta: 'Log In',
  },
  {
    id: 'officer',
    title: 'Ward Officer / Admin',
    badge: 'Server-Assigned Role',
    icon: Shield,
    accent: 'border-amber-200 bg-amber-50 text-amber-900',
    description:
      'Inspect the 40:30:30 ranked queue and synchronized Leaflet map. Correct AI category or severity, log immediate-hazard overrides, assign crews, and approve or reopen evidence.',
    capabilities: [
      'Single-marker incident map colored by priority tier',
      'Department & field worker assignment controls',
      'Before/after evidence review with mandatory reopen reason',
    ],
    route: '/admin',
    primaryCta: 'Officer Log In',
    secondaryCta: 'View Queue Spec',
  },
  {
    id: 'worker',
    title: 'Field Worker Crew',
    badge: 'Task-Scoped Access',
    icon: HardHat,
    accent: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    description:
      'Access only incidents assigned to your account. Transition jobs to In Progress, upload geo-tagged after-photos, view advisory AI verdicts, and resubmit flagged evidence.',
    capabilities: [
      'Focused list of assigned tasks only (403 on unassigned)',
      'One-tap Start Work & post-repair photo upload',
      'Clear advisory feedback if evidence is flagged Suspicious',
    ],
    route: '/worker',
    primaryCta: 'Worker Log In',
    secondaryCta: 'View Task Spec',
  },
]

export function RolePortalsSection() {
  const { isSignedIn } = useCivicAuth()

  return (
    <section id="roles" className="border-b border-slate-200 bg-slate-50 py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-civic-blue">
              Role-Based Access Control (F01)
            </p>
            <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-navy-900 sm:text-3xl">
              Dedicated Portals for Citizens, Ward Officers, and Field Crews
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-700">
              Authentication is powered by Clerk JWTs verified server-side. Citizen profiles provision on
              first sign-in; officer and worker roles are assigned strictly server-side—never from
              signup metadata.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/sign-in"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-navy-900 transition-colors hover:border-navy-900"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Log In
            </Link>
            <Link
              to="/sign-up"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-navy-800"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Sign Up
            </Link>
          </div>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          {ROLES.map((item) => {
            const Icon = item.icon
            return (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-white">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className={`rounded-full border px-3 py-1 text-xs font-bold ${item.accent}`}>
                      {item.badge}
                    </span>
                  </div>

                  <h3 className="mt-5 font-display text-xl font-bold text-navy-900">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>

                  <ul className="mt-5 space-y-2.5 border-t border-slate-100 pt-4">
                    {item.capabilities.map((cap) => (
                      <li key={cap} className="flex items-start gap-2 text-xs font-medium text-slate-700">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-civic-blue" aria-hidden="true" />
                        <span>{cap}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-5">
                  {isSignedIn ? (
                    <Link
                      to={item.route}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-navy-800"
                    >
                      Open {item.title}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  ) : item.id === 'citizen' ? (
                    <>
                      <Link
                        to="/sign-up"
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-navy-800"
                      >
                        <UserPlus className="h-4 w-4" aria-hidden="true" />
                        Sign Up
                      </Link>
                      <Link
                        to="/sign-in"
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-navy-900 transition-colors hover:bg-slate-50"
                      >
                        <LogIn className="h-4 w-4" aria-hidden="true" />
                        Log In
                      </Link>
                    </>
                  ) : (
                    <Link
                      to={`/sign-in?role=${item.id}`}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-navy-900 transition-colors hover:border-navy-900 hover:bg-slate-50"
                    >
                      <LogIn className="h-4 w-4" aria-hidden="true" />
                      {item.primaryCta}
                    </Link>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
