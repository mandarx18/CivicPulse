import {
  AlertOctagon,
  AlertTriangle,
  Construction,
  CopyCheck,
  Droplets,
  Lightbulb,
  MapPinned,
  Navigation,
  Trash2,
  Waves,
} from 'lucide-react'
import { ISSUE_CATEGORIES } from '../features/priority'

const CATEGORY_ICONS = {
  pothole: Construction,
  overflowing_bin: Trash2,
  illegal_dumping: AlertOctagon,
  waterlogging: Droplets,
  streetlight: Lightbulb,
  road_damage: AlertTriangle,
  sewage: Waves,
}

export function ProblemCategoriesSection() {
  return (
    <section id="problem" className="civic-grid-bg border-b border-slate-200 bg-slate-50 py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-wider text-civic-blue">
            Intake &amp; Deduplication
          </p>
          <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-navy-900 sm:text-3xl">
            Stop Flooding Ward Queues with Duplicate Complaints.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-700">
            Citizens submit a photo with GPS (or a manual map pin fallback) in seconds. Instead of
            creating dozens of separate tickets for the same street hazard, CivicPulse AI checks nearby
            active incidents and links confirmed duplicates to a single map marker.
          </p>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-12">
          {/* Four core municipal categories */}
          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
            {ISSUE_CATEGORIES.map((category) => {
              const Icon = CATEGORY_ICONS[category.id] || AlertTriangle
              return (
                <article
                  key={category.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-colors hover:border-navy-900/30"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-navy-900 text-white">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 font-mono text-xs font-semibold text-amber-900">
                        Default Sev {category.defaultSeverity}/5
                      </span>
                    </div>
                    <h3 className="mt-4 font-display text-lg font-bold text-navy-900">
                      {category.label}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                      {category.description}
                    </p>
                  </div>
                  <p className="mt-4 border-t border-slate-100 pt-3 text-xs font-semibold text-slate-500">
                    Routing target: <span className="text-navy-900">{category.department}</span>
                  </p>
                </article>
              )
            })}
          </div>

          {/* 50m Duplicate Detection Explainer Card */}
          <aside className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-900">
                <CopyCheck className="h-4 w-4" aria-hidden="true" />
                50m Haversine + Visual Match
              </div>
              <h3 className="mt-4 font-display text-xl font-bold text-navy-900">
                Citizen-Confirmed Grouping, Zero Blind Auto-Merges
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                When a new report arrives, the backend searches active incidents within{' '}
                <span className="font-mono font-semibold text-navy-900">50 meters</span> in the same
                confirmed category and compares both{' '}
                <span className="font-mono font-semibold text-navy-900">CLIP cosine (≥ 0.85)</span> and{' '}
                <span className="font-mono font-semibold text-navy-900">64-bit pHash (≤ 8)</span>.
              </p>

              <div className="mt-5 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-start gap-3">
                  <Navigation className="mt-0.5 h-4 w-4 shrink-0 text-civic-blue" aria-hidden="true" />
                  <div className="text-xs text-slate-700">
                    <span className="font-bold text-navy-900">Top 3 Candidates Shown:</span> Distance in
                    meters, similarity score (explicitly not probability), thumbnail, and tracking code.
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <MapPinned className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                  <div className="text-xs text-slate-700">
                    <span className="font-bold text-navy-900">Distinct Reports Preserved:</span> Linking
                    increments the unique reporter count on one shared incident marker while keeping
                    individual report records intact.
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 rounded-lg border border-slate-200 bg-navy-900 px-4 py-3 text-xs text-slate-200">
              <strong className="text-white">GPS Denied Fallback:</strong> Citizens can drop a manual
              map pin anytime; uncertain locations (&gt; 50m accuracy or manual) are clearly flagged for
              officer verification.
            </div>
          </aside>
        </div>
      </div>
    </section>
  )
}
