import {
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  Layers,
  ShieldAlert,
  UserCheck,
  Wrench,
} from 'lucide-react'

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Photo & Location Intake',
    icon: Camera,
    detail:
      'Citizen captures an issue photo (max 8 MB JPEG/PNG) with GPS coordinates or a manual map pin fallback, plus an optional description.',
  },
  {
    step: '02',
    title: 'Local CLIP Suggestion',
    icon: Cpu,
    detail:
      'On-device openai/clip-vit-base-patch32 proposes a category and flags low-margin ambiguity. Citizens confirm or override before submission.',
  },
  {
    step: '03',
    title: 'Candidate Grouping (50m)',
    icon: Layers,
    detail:
      'Matching active incidents within 50m appear with distance and similarity scores. Citizens choose to link or file separately.',
  },
  {
    step: '04',
    title: '40:30:30 Ranked Queue',
    icon: ClipboardCheck,
    detail:
      'Ward officers inspect one marker per incident on a Leaflet map, review severity (1–5), log hazard overrides, and assign a department crew.',
  },
  {
    step: '05',
    title: 'Field Worker Execution',
    icon: Wrench,
    detail:
      'Assigned workers view only their tasks, mark work In Progress, and upload an after-photo with location evidence upon completion.',
  },
  {
    step: '06',
    title: 'Proof-of-Resolution Review',
    icon: UserCheck,
    detail:
      'pHash reuse checks and CLIP before/after comparison produce an advisory verdict. Officer approval is required before closure and citizen feedback.',
  },
]

const ADVISORY_VERDICTS = [
  {
    label: 'Verified (Advisory)',
    tone: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    dot: 'bg-emerald-600',
    rule: 'Issue-absent score exceeds issue-present by tuned margin and distance ≤ 50m. Still awaits officer approval.',
  },
  {
    label: 'Suspicious',
    tone: 'border-amber-200 bg-amber-50 text-amber-900',
    dot: 'bg-amber-500',
    rule: 'Reused/near-identical before/after pHash, missing/distant GPS, or ambiguous/unavailable AI. Returns for review.',
  },
  {
    label: 'Failed',
    tone: 'border-red-200 bg-red-50 text-red-900',
    dot: 'bg-red-600',
    rule: 'Original civic issue remains clearly visible in after-photo. Incident returns to In Progress with an audit event.',
  },
]

export function WorkflowSection() {
  return (
    <section id="workflow" className="border-b border-slate-200 bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-wider text-civic-blue">
            End-to-End Accountability
          </p>
          <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-navy-900 sm:text-3xl">
            From Citizen Photo to Verified Closure in Six Auditable Steps
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-700">
            Every status transition is owned by the REST API and recorded in an immutable event log—no
            unverified closures and no black-box decisions.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {WORKFLOW_STEPS.map((item) => {
            const Icon = item.icon
            return (
              <article
                key={item.step}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-6 transition-colors hover:bg-white hover:shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-navy-900">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="font-mono text-sm font-bold text-slate-400">STEP {item.step}</span>
                </div>
                <h3 className="mt-4 font-display text-lg font-bold text-navy-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.detail}</p>
              </article>
            )
          })}
        </div>

        {/* Proof of Resolution Banner */}
        <div className="mt-12 rounded-2xl border border-slate-200 bg-navy-900 p-6 text-white sm:p-8">
          <div className="flex flex-col gap-4 border-b border-white/15 pb-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Proof-of-Resolution Policy
              </div>
              <h3 className="mt-2 font-display text-xl font-bold text-white sm:text-2xl">
                AI Advises. Ward Officers Approve. Citizens Confirm.
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                Visual similarity never auto-closes an incident. Workers upload post-repair evidence,
                and ward officers compare before/after images side-by-side before marking Resolved.
              </p>
            </div>
            <div className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-semibold text-slate-100">
              <ShieldAlert className="h-4 w-4 text-amber-400" aria-hidden="true" />
              Reopening always logs a mandatory reason
            </div>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {ADVISORY_VERDICTS.map((verdict) => (
              <div
                key={verdict.label}
                className="rounded-xl border border-white/15 bg-white/5 p-4"
              >
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${verdict.tone}`}
                >
                  <span className={`h-2 w-2 rounded-full ${verdict.dot}`} aria-hidden="true" />
                  {verdict.label}
                </span>
                <p className="mt-3 text-xs leading-relaxed text-slate-200">{verdict.rule}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
