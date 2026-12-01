import { Link } from 'react-router-dom'
import { Database, EyeOff, LockKeyhole, LogIn, ServerCog, UserPlus } from 'lucide-react'
import { useCivicAuth } from '../auth/authContext'

const SAFEGUARDS = [
  {
    icon: LockKeyhole,
    title: 'Clerk JWKS Verification',
    detail:
      'Every protected API call validates the Clerk Bearer token against JWKS, issuer, expiry, and authorized parties—rejecting missing or citizen-escalated admin requests with 401/403.',
  },
  {
    icon: EyeOff,
    title: 'Private Storage & Redacted Public View',
    detail:
      'Incident and evidence photos live in a private Supabase bucket served only via short-lived signed URLs after ownership checks. Reporter identities and exact private coordinates are never exposed publicly.',
  },
  {
    icon: ServerCog,
    title: 'Gemini Vision & Degraded Mode',
    detail:
      'Gemini classifies civic photos with structured JSON. If AI is unavailable, CivicPulse enters explicit degraded/manual mode—never fabricating scores.',
  },
  {
    icon: Database,
    title: 'Atomic Idempotent Grouping',
    detail:
      'Every report remains auditable while nearby open issues are grouped using category and Haversine distance checks.',
  },
]

export function TrustArchitectureSection() {
  const { isSignedIn, homePath } = useCivicAuth()

  return (
    <section id="architecture" className="bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-wider text-civic-blue">
            Architecture &amp; Engineering Integrity
          </p>
          <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-navy-900 sm:text-3xl">
            Built for Privacy, Auditability, and Real-World Failure Modes
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-700">
            Designed around a React + Vite + Tailwind + Leaflet frontend, a Node.js REST API with
            Gemini Vision, and Supabase PostgreSQL + private Storage.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2">
          {SAFEGUARDS.map((item) => {
            const Icon = item.icon
            return (
              <article
                key={item.title}
                className="flex gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-6"
              >
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-navy-900 text-white">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-display text-base font-bold text-navy-900">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{item.detail}</p>
                </div>
              </article>
            )
          })}
        </div>

        {/* Bottom Conversion CTA */}
        <div className="mt-12 flex flex-col items-start justify-between gap-5 rounded-2xl border border-navy-900 bg-navy-900 p-6 text-white sm:mt-14 sm:p-8 md:flex-row md:items-center">
          <div className="max-w-2xl">
            <h3 className="font-display text-xl font-extrabold tracking-tight text-white sm:text-2xl">
              Ready to report an issue or access your ward console?
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-200">
              Create a citizen account in seconds or log in with your assigned municipal role.
            </p>
          </div>
          <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            {isSignedIn ? (
              <Link
                to={homePath}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-white px-6 py-3 text-sm font-bold text-navy-900 transition-colors hover:bg-slate-100 sm:w-auto"
              >
                Continue to Portal
              </Link>
            ) : (
              <>
                <Link
                  to="/sign-in"
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg border border-white/30 bg-navy-800 px-5 py-3 text-sm font-semibold text-white transition-colors hover:border-white hover:bg-navy-700 sm:w-auto"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  Log In
                </Link>
                <Link
                  to="/sign-up"
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-white px-6 py-3 text-sm font-bold text-navy-900 transition-colors hover:bg-slate-100 sm:w-auto"
                >
                  <UserPlus className="h-4 w-4 text-civic-blue" aria-hidden="true" />
                  Sign Up Free
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
