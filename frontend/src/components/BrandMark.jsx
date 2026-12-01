export function BrandMark({ inverted = false }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        className={`flex h-9 w-9 items-center justify-center rounded-lg border ${
          inverted
            ? 'border-white/20 bg-white text-navy-900'
            : 'border-navy-900/10 bg-navy-900 text-white'
        }`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M3 12h4l2.5-6 4 12 2.5-6H21" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={`font-display text-base font-bold tracking-tight ${
            inverted ? 'text-white' : 'text-navy-900'
          }`}
        >
          CivicPulse <span className={inverted ? 'text-sky-300' : 'text-civic-blue'}>AI</span>
        </span>
        <span
          className={`mt-0.5 text-[11px] font-medium tracking-wide uppercase ${
            inverted ? 'text-slate-300' : 'text-slate-600'
          }`}
        >
          Municipal Triage &amp; Proof
        </span>
      </span>
    </span>
  )
}
