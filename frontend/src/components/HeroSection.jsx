import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  LogIn,
  MapPin,
  ShieldCheck,
  SlidersHorizontal,
  UserPlus,
} from 'lucide-react'
import {
  SEVERITY_RUBRIC,
  STATE_MACHINE_STEPS,
  computePriorityBreakdown,
} from '../features/priority'
import { useCivicAuth } from '../auth/authContext'

export function HeroSection() {
  const { isSignedIn, homePath } = useCivicAuth()
  const [severity, setSeverity] = useState(4)
  const [reporters, setReporters] = useState(5)
  const [days, setDays] = useState(3)

  const breakdown = computePriorityBreakdown(severity, reporters, days)

  const tierStyles = {
    Critical: {
      badge: 'border-amber-600/40 bg-amber-50 text-amber-900',
      dot: 'bg-amber-600',
    },
    High: {
      badge: 'border-amber-500/30 bg-amber-50 text-amber-800',
      dot: 'bg-amber-500',
    },
    Normal: {
      badge: 'border-emerald-600/30 bg-emerald-50 text-emerald-900',
      dot: 'bg-emerald-600',
    },
  }[breakdown.tier]

  return (
    <section className="relative overflow-hidden bg-navy-900 text-white">
      <div className="civic-navy-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-sky-700/20 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        <div className="grid items-start gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left column: Value prop & primary auth/report CTAs */}
          <div className="lg:col-span-7">
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-slate-100">
              <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <span>CivicPulse AI · Evidence-Backed Municipal Triage</span>
            </div>

            <h1 className="mt-6 font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl sm:leading-[1.12]">
              Turn Repeated Civic Complaints into Ranked, Verified Repairs.
            </h1>

            <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-200 sm:text-lg">
              Municipal teams face duplicated, unranked reports for overflowing bins, illegal dumping,
              potholes, and waterlogging. CivicPulse AI links citizen photo intake, local CLIP
              classification, 50m duplicate grouping, deterministic 40:30:30 triage, and
              Proof-of-Resolution in one accountable workflow.
            </p>

            {/* Explicit Sign Up, Log In, and Report CTAs */}
            <div className="mt-7 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3.5">
              {isSignedIn ? (
                <Link
                  to={homePath}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-white px-6 py-3 text-base font-bold text-navy-900 shadow-sm transition-colors hover:bg-slate-100 sm:w-auto"
                >
                  <Camera className="h-5 w-5 text-civic-blue" aria-hidden="true" />
                  Go to Your Portal
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              ) : (
                <>
                  <Link
                    to="/sign-up"
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-white px-6 py-3 text-base font-bold text-navy-900 shadow-sm transition-colors hover:bg-slate-100 sm:w-auto"
                  >
                    <UserPlus className="h-5 w-5 text-civic-blue" aria-hidden="true" />
                    Sign Up to Report
                  </Link>
                  <Link
                    to="/sign-in"
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg border border-white/30 bg-navy-800/80 px-6 py-3 text-base font-semibold text-white transition-colors hover:border-white hover:bg-navy-800 sm:w-auto"
                  >
                    <LogIn className="h-5 w-5 text-sky-300" aria-hidden="true" />
                    Log In
                  </Link>
                </>
              )}

              <a
                href="#workflow"
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-semibold text-slate-200 underline-offset-4 transition-colors hover:text-white hover:underline sm:w-auto"
              >
                Explore the 6-Step Workflow
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>

            {/* Key grounded system highlights */}
            <dl className="mt-10 grid grid-cols-1 gap-4 border-t border-white/15 pt-8 sm:grid-cols-3">
              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  <MapPin className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  50m Grouping
                </dt>
                <dd className="mt-1.5 text-sm font-medium text-white">
                  Haversine + CLIP cosine &amp; pHash candidates—confirmed by citizens, never auto-merged.
                </dd>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  <SlidersHorizontal className="h-4 w-4 text-sky-300" aria-hidden="true" />
                  40 / 30 / 30 Rank
                </dt>
                <dd className="mt-1.5 text-sm font-medium text-white">
                  Rule-based severity, unique reporter count, and waiting days with logged overrides.
                </dd>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  Verified Closure
                </dt>
                <dd className="mt-1.5 text-sm font-medium text-white">
                  Advisory before/after AI check plus mandatory ward officer sign-off before closure.
                </dd>
              </div>
            </dl>
          </div>

          {/* Right column: Interactive PRD 40:30:30 Formula Walkthrough Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl">
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-civic-blue">
                    Interactive Formula Preview
                  </p>
                  <h2 className="mt-1 font-display text-lg font-bold text-navy-900">
                    40 : 30 : 30 Priority Triage
                  </h2>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${tierStyles.badge}`}
                >
                  <span className={`h-2 w-2 rounded-full ${tierStyles.dot}`} aria-hidden="true" />
                  {breakdown.tier} ({breakdown.total})
                </span>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-slate-600">
                Try the exact deterministic scoring rule from the PRD. Default values match the PRD
                worked example (Severity 4, 5 unique reporters, 3 waiting days ={' '}
                <span className="font-mono font-semibold text-navy-900">59.9</span>).
              </p>

              <div className="mt-5 space-y-4">
                <div>
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor="severity-slider" className="font-semibold text-navy-900">
                      Severity (40% weight)
                    </label>
                    <span className="font-mono text-xs font-bold text-navy-900">
                      {severity}/5 → {breakdown.severityPoints} pts
                    </span>
                  </div>
                  <input
                    id="severity-slider"
                    type="range"
                    min="1"
                    max="5"
                    step="1"
                    value={severity}
                    onChange={(e) => setSeverity(Number(e.target.value))}
                    className="mt-1.5 h-2 w-full cursor-pointer accent-navy-900"
                  />
                  <p className="mt-1 text-xs text-slate-600">
                    Rubric {severity}: {SEVERITY_RUBRIC[severity]}
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor="reporters-slider" className="font-semibold text-navy-900">
                      Unique Reporters (30% weight, cap 10)
                    </label>
                    <span className="font-mono text-xs font-bold text-navy-900">
                      {reporters} {reporters === 1 ? 'citizen' : 'citizens'} → {breakdown.reporterPoints} pts
                    </span>
                  </div>
                  <input
                    id="reporters-slider"
                    type="range"
                    min="1"
                    max="12"
                    step="1"
                    value={reporters}
                    onChange={(e) => setReporters(Number(e.target.value))}
                    className="mt-1.5 h-2 w-full cursor-pointer accent-navy-900"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor="days-slider" className="font-semibold text-navy-900">
                      Waiting Days (30% weight, cap 7)
                    </label>
                    <span className="font-mono text-xs font-bold text-navy-900">
                      {days} {days === 1 ? 'day' : 'days'} → {breakdown.agingPoints} pts
                    </span>
                  </div>
                  <input
                    id="days-slider"
                    type="range"
                    min="0"
                    max="10"
                    step="1"
                    value={days}
                    onChange={(e) => setDays(Number(e.target.value))}
                    className="mt-1.5 h-2 w-full cursor-pointer accent-navy-900"
                  />
                </div>
              </div>

              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Computed Queue Score</span>
                  <span className="font-mono text-base font-bold text-navy-900">
                    {breakdown.total} / 100
                  </span>
                </div>
                <div
                  className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
                  role="progressbar"
                  aria-valuenow={breakdown.total}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Computed priority score"
                >
                  <div
                    className={`h-full transition-all duration-200 ${
                      breakdown.tier === 'Normal' ? 'bg-emerald-600' : 'bg-amber-600'
                    }`}
                    style={{ width: `${Math.min(breakdown.total, 100)}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-600">
                  <span>Normal &lt; 50</span>
                  <span>High ≥ 50</span>
                  <span>Critical ≥ 75</span>
                </div>
              </div>

              {/* State machine footer */}
              <div className="mt-5 border-t border-slate-200 pt-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  API-Owned Incident State Machine
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {STATE_MACHINE_STEPS.map((step, index) => (
                    <span
                      key={step}
                      className={`inline-flex items-center rounded-md px-2 py-1 text-[11px] font-semibold ${
                        index === 4
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : index === 3
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {step}
                    </span>
                  ))}
                </div>
                {severity === 5 && (
                  <p className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Immediate hazard override eligible (reason logged in audit trail).
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
