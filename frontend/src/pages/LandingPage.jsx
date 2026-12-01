import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { UserButton } from '@clerk/react'
import { isClerkConfigured, useCivicAuth } from '../auth/authContext'
import { IssueTypeGlyph, LandingCityMap3D } from '../components/LandingCityMap3D'
import {
  BeforeAfterCompare,
  DuplicateGroupingWidget,
  LiveComplaintTracker,
  PrioritySimulatorSection,
} from '../components/LandingInteractiveSections'
import '../styles/landing.css'

const METRO_STEPS = [
  {
    num: 1,
    pill: 'Citizen',
    title: 'Photo & location intake',
    desc: 'Capture an issue photo up to 8 MB with live GPS or a manual map pin.',
    icon: (
      <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
        <circle cx="12" cy="13" r="3.5" />
      </svg>
    ),
  },
  {
    num: 2,
    pill: 'On-device AI',
    title: 'Local AI suggestion',
    desc: 'On-device AI proposes the category for quick citizen confirmation.',
    icon: (
      <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="5" y="5" width="14" height="14" rx="2" />
        <path d="M9 9h6v6H9z" />
      </svg>
    ),
  },
  {
    num: 3,
    pill: 'Citizen',
    title: 'Candidate grouping (50m)',
    desc: 'Nearby active reports appear so citizens can link duplicates safely.',
    icon: (
      <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3l9 5-9 5-9-5z" />
        <path d="M3 13l9 5 9-5" />
      </svg>
    ),
  },
  {
    num: 4,
    pill: 'Ward officer',
    title: '40:30:30 ranked queue',
    desc: 'Officers inspect ranked incidents on a single-marker map and assign crews.',
    icon: (
      <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 7h10M4 12h14M4 17h8" />
      </svg>
    ),
  },
  {
    num: 5,
    pill: 'Field crew',
    title: 'Field worker execution',
    desc: 'Assigned crews start work and upload geo-tagged after-repair photos.',
    icon: (
      <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M14 6l4 4-9 9H5v-4z" />
      </svg>
    ),
  },
  {
    num: 6,
    pill: 'Ward officer',
    title: 'Proof-of-resolution review',
    desc: 'Advisory AI checks the pair, then a mandatory officer sign-off closes it.',
    icon: (
      <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M8 12l3 3 5-6" />
      </svg>
    ),
  },
]

const SECURITY_CARDS = [
  {
    title: 'Verified role access',
    desc: 'Every protected route validates session tokens and blocks unauthorized admin actions.',
    detail: 'Clerk JWKS verification, issuer and expiry checks on every API call.',
    icon: (
      <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="5" y="11" width="14" height="9" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </svg>
    ),
  },
  {
    title: 'Private photo storage',
    desc: 'Reporter identities and exact home coordinates are never exposed on public feeds.',
    detail: 'Private bucket, short-lived signed URLs, redacted public view.',
    icon: (
      <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z" />
        <path d="M4 4l16 16" />
      </svg>
    ),
  },
  {
    title: 'Honest local AI & fallback',
    desc: 'When AI is unavailable, CivicPulse switches to explicit manual review without faking scores.',
    detail: 'Local vision model plus perceptual hash, with an explicit degraded mode.',
    icon: (
      <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="5" y="5" width="14" height="14" rx="2" />
        <path d="M9 9h6v6H9z" />
      </svg>
    ),
  },
  {
    title: 'Atomic grouping',
    desc: 'Linking duplicates and recording audit events commit together in one safe database step.',
    detail: 'Single transaction with locking against closed targets.',
    icon: (
      <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
        <ellipse cx="12" cy="6" rx="7" ry="3" />
        <path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3" />
      </svg>
    ),
  },
  {
    title: 'Zero blind auto-merges',
    desc: 'Nearby candidates are suggested to citizens rather than merged silently behind the scenes.',
    detail: 'Distance and similarity are shown, never presented as probability.',
    icon: (
      <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3l9 5-9 5-9-5z" />
        <path d="M3 13l9 5 9-5" />
      </svg>
    ),
  },
  {
    title: 'Immutable audit trail',
    desc: 'Every assignment, severity override, approval and reopen reason is permanently logged.',
    detail: 'Append-only event log owned by the REST API.',
    icon: (
      <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 3h8l4 4v14H7z" />
        <path d="M15 3v4h4M10 12h6M10 16h6" />
      </svg>
    ),
  },
]

const TICKER_ITEMS = [
  'POTHOLES',
  'GARBAGE',
  'DRAINAGE',
  'STREETLIGHTS',
  'RANKED BY 40:30:30',
  'PROOF BEFORE CLOSURE',
]

function LogoMark() {
  return (
    <>
      <i>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 12h4l2-6 4 12 2-6h6" />
        </svg>
      </i>
      <span>
        CivicPulse AI
        <small>MUNICIPAL TRIAGE &amp; PROOF</small>
      </span>
    </>
  )
}

export function LandingPage() {
  const { isLoaded, isSignedIn, role, homePath, signOut } = useCivicAuth()
  const [activeNav, setActiveNav] = useState('')

  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return undefined
    const sectionIds = ['intake', 'steps', 'portals', 'security']
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveNav(`#${entry.target.id}`)
          }
        }
      },
      { rootMargin: '-45% 0px -50% 0px' }
    )

    sectionIds.forEach((id) => {
      const el = document.getElementById(id)
      if (el) io.observe(el)
    })

    return () => io.disconnect()
  }, [])

  const reportTarget = isSignedIn && role === 'citizen' ? '/report' : '/sign-up'
  const myIssuesTarget = isSignedIn && role === 'citizen' ? '/my-issues' : '/sign-in'
  const adminTarget = isSignedIn && role === 'admin' ? '/admin' : '/sign-in?role=admin'
  const workerTarget = isSignedIn && role === 'worker' ? '/worker' : '/sign-in?role=worker'

  return (
    <div className="cp-landing">
      <header className="nav">
        <div className="wrap">
          <a className="logo" href="#top" aria-label="CivicPulse AI home">
            <LogoMark />
          </a>

          <nav className="links" aria-label="Primary">
            {[
              { href: '#intake', label: 'Intake & Grouping' },
              { href: '#steps', label: '6-Step Loop' },
              { href: '#portals', label: 'Portals' },
              { href: '#security', label: 'Security & AI' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className={activeNav === item.href ? 'on' : ''}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="navcta">
            {isLoaded && isSignedIn ? (
              <>
                <Link className="btn p sm" to={homePath || '/report'}>
                  Open Workspace
                </Link>
                {isClerkConfigured ? (
                  <UserButton />
                ) : (
                  <button type="button" className="btn g sm" onClick={signOut}>
                    Sign Out
                  </button>
                )}
              </>
            ) : (
              <>
                <Link className="btn g sm" to="/sign-in">
                  Log In
                </Link>
                <Link className="btn p sm" to="/sign-up">
                  Sign Up
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <div className="wrap">
            <div className="hgrid">
              <div>
                <span className="live">
                  <i />
                  LIVE · 40:30:30 TRIAGE
                </span>
                <h1>
                  Turn repeated civic complaints into ranked,{' '}
                  <span className="hl">verified repairs</span>.
                </h1>
                <p className="lead">
                  Citizens snap a photo. Nearby duplicates group into one ticket. Ward crews fix
                  the highest-impact hazards first, with before-and-after proof.
                </p>

                <div className="hcta">
                  {isLoaded && isSignedIn ? (
                    <>
                      <Link className="btn p" to={homePath || '/report'}>
                        <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                          <circle cx="12" cy="13" r="3.5" />
                        </svg>
                        Open {role ? `${role[0].toUpperCase()}${role.slice(1)}` : ''} Workspace
                      </Link>
                      {role === 'citizen' && (
                        <Link className="btn g" to="/my-issues">
                          View My Issues
                        </Link>
                      )}
                    </>
                  ) : (
                    <>
                      <Link className="btn p" to="/sign-up">
                        <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                          <circle cx="12" cy="13" r="3.5" />
                        </svg>
                        Sign Up to Report
                      </Link>
                      <Link className="btn g" to="/sign-in">
                        Log In
                      </Link>
                    </>
                  )}
                </div>

                <div style={{ marginTop: 22 }}>
                  <a className="tlink" href="#steps">
                    Explore the 6-step workflow
                    <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  </a>
                </div>
              </div>

              <LandingCityMap3D reportPath={reportTarget} />
            </div>

            <div className="trust">
              <div>
                <span className="ic">
                  <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 21s7-5.6 7-11a7 7 0 0 0-14 0c0 5.4 7 11 7 11z" />
                    <circle cx="12" cy="10" r="2.5" />
                  </svg>
                </span>
                <p>
                  <b>50m grouping</b>Duplicate reports are linked, never auto-merged.
                </p>
              </div>
              <div>
                <span className="ic">
                  <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M4 7h10M4 12h14M4 17h8" />
                  </svg>
                </span>
                <p>
                  <b>40/30/30 ranking</b>Transparent severity, crowd and age score.
                </p>
              </div>
              <div>
                <span className="ic">
                  <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M8 12l3 3 5-6" />
                  </svg>
                </span>
                <p>
                  <b>Verified closure</b>Officer approval on before-and-after proof.
                </p>
              </div>
            </div>
          </div>
        </section>

        <div className="tick" aria-hidden="true">
          <div>
            {[...TICKER_ITEMS, ...TICKER_ITEMS, ...TICKER_ITEMS, ...TICKER_ITEMS].map((item, idx) => (
              <span key={idx}>{item}</span>
            ))}
          </div>
        </div>

        <PrioritySimulatorSection />

        <section id="intake">
          <div className="wrap">
            <span className="eyebrow">Intake &amp; deduplication</span>
            <h2 className="h2" style={{ maxWidth: '21ch' }}>
              Stop flooding ward queues with duplicate complaints.
            </h2>
            <p className="lead">
              A citizen submits a photo and location pin in seconds. Nearby active issues appear
              for confirmation, so teams work from one clean ticket per street hazard.
            </p>

            <div className="igrid">
              <article className="card it">
                <div className="bd">
                  <span className="ib">
                    <IssueTypeGlyph type="pothole" className="ico" />
                  </span>
                  <h3>Pothole &amp; road damage</h3>
                  <p>Craters, broken asphalt and hazardous commuter depressions.</p>
                  <div className="rt">
                    Routes to <b>Roads &amp; Traffic Engineering</b>
                  </div>
                </div>
              </article>

              <article className="card it">
                <div className="bd">
                  <span className="ib">
                    <IssueTypeGlyph type="garbage" className="ico" />
                  </span>
                  <h3>Overflowing garbage bin</h3>
                  <p>Public receptacles spilling onto footpaths and attracting pests.</p>
                  <div className="rt">
                    Routes to <b>Solid Waste Management</b>
                  </div>
                </div>
              </article>

              <article className="card it">
                <div className="bd">
                  <span className="ib">
                    <IssueTypeGlyph type="drainage" className="ico" />
                  </span>
                  <h3>Waterlogging &amp; drainage</h3>
                  <p>Blocked drains and standing water creating traffic and health risks.</p>
                  <div className="rt">
                    Routes to <b>Stormwater &amp; Drainage</b>
                  </div>
                </div>
              </article>

              <article className="card it">
                <div className="bd">
                  <span className="ib">
                    <IssueTypeGlyph type="light" className="ico" />
                  </span>
                  <h3>Streetlight outage</h3>
                  <p>Dark poles and failed LED fixtures on roads and crossings.</p>
                  <div className="rt">
                    Routes to <b>Electrical &amp; Lighting</b>
                  </div>
                </div>
              </article>
            </div>

            <div className="grp">
              <div>
                <span className="pill st-resolved">
                  <svg className="ico" style={{ width: 13, height: 13 }} viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 12l4 4 10-10" />
                  </svg>
                  Zero blind auto-merges
                </span>
                <h3>Citizen-confirmed grouping</h3>
                <p className="lead" style={{ fontSize: 16 }}>
                  Before creating a ticket, CivicPulse shows up to 3 nearby matches within 50m. The
                  citizen decides whether to link to an existing report or file a new one.
                </p>
              </div>
              <DuplicateGroupingWidget />
            </div>
          </div>
        </section>

        <section id="steps" style={{ background: '#fff', borderBlock: '2px solid var(--ink)' }}>
          <div className="wrap metrow">
            <div className="intro">
              <span className="eyebrow">End-to-end accountability</span>
              <h2 className="h2" style={{ maxWidth: '15ch' }}>
                One line from photo to verified closure.
              </h2>
              <p className="lead">
                Every status change is recorded in an immutable timeline. No unverified closures,
                no black-box decisions.
              </p>
            </div>

            <ol className="metro">
              {METRO_STEPS.map((step) => (
                <li key={step.num}>
                  <span className="stn">{step.num}</span>
                  <article className="card step">
                    <div className="tp">
                      <span className="ib" style={{ width: 40, height: 40 }}>
                        {step.icon}
                      </span>
                      <span className="pill">{step.pill}</span>
                    </div>
                    <h3>{step.title}</h3>
                    <p>{step.desc}</p>
                  </article>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="proof">
          <div className="wrap pgrid">
            <div>
              <span className="eyebrow">Proof-of-resolution policy</span>
              <h2 className="h2" style={{ maxWidth: '13ch' }}>
                AI advises. Officers approve. Citizens confirm.
              </h2>
              <p className="lead">
                Drag the handle to compare the citizen’s original photo with the crew’s after-repair
                photo. Reopened issues keep a mandatory reason in the audit log.
              </p>
              <div className="verd">
                <div>
                  <span className="pill st-resolved">Verified</span>
                  <p>
                    <b>After-photo shows the hazard cleared</b> within 50m of the site. Awaits
                    officer approval.
                  </p>
                </div>
                <div>
                  <span className="pill st-pending">Suspicious</span>
                  <p>
                    <b>Photo matches the original</b> or GPS is distant. Flagged for closer
                    review.
                  </p>
                </div>
                <div>
                  <span
                    className="pill"
                    style={{ color: '#B42318', background: '#FDECEA', borderColor: '#F7C5BF' }}
                  >
                    Failed
                  </span>
                  <p>
                    <b>Original issue still visible.</b> Ticket returns to In Progress
                    automatically.
                  </p>
                </div>
              </div>
            </div>

            <BeforeAfterCompare />
          </div>
        </section>

        <section id="portals" style={{ background: '#fff', borderBlock: '2px solid var(--ink)' }}>
          <div className="wrap">
            <span className="eyebrow">Role-based access control</span>
            <h2 className="h2" style={{ maxWidth: '20ch' }}>
              Dedicated portals for citizens, officers, and field crews.
            </h2>
            <p className="lead">
              Citizen profiles provision on first sign-in. Officer and field-worker roles are
              assigned strictly server-side.
            </p>

            <div className="portals">
              <article className="card pt rec">
                <div className="top">
                  <span className="ib">
                    <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
                      <circle cx="9" cy="8" r="3.5" />
                      <path d="M3 20c0-3.5 2.7-6 6-6M15 16l2 2 4-4" />
                    </svg>
                  </span>
                  <span
                    className="pill"
                    style={{ background: 'var(--hv)', borderColor: 'var(--ink)', color: 'var(--ink)' }}
                  >
                    Recommended
                  </span>
                </div>
                <h3>Citizen portal</h3>
                <p>
                  Report potholes, overflowing bins or waterlogging in seconds, then follow every
                  repair.
                </p>
                <ul>
                  <li>Guided photo intake with manual pin fallback</li>
                  <li>Duplicate check before creating new tickets</li>
                  <li>Live status timeline and post-repair feedback</li>
                </ul>
                <div className="acts">
                  {isSignedIn && role === 'citizen' ? (
                    <>
                      <Link className="btn p" to="/report">
                        Report Issue
                      </Link>
                      <Link className="btn g" to="/my-issues">
                        My Issues
                      </Link>
                    </>
                  ) : (
                    <>
                      <Link className="btn p" to="/sign-up">
                        Sign Up
                      </Link>
                      <Link className="btn g" to="/sign-in">
                        Log In
                      </Link>
                    </>
                  )}
                </div>
              </article>

              <article className="card pt">
                <div className="top">
                  <span className="ib">
                    <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
                    </svg>
                  </span>
                  <span className="pill">Server-assigned</span>
                </div>
                <h3>Ward officer / admin</h3>
                <p>
                  Triage ranked ward queues on a single-marker map, assign crews and sign off on
                  proof.
                </p>
                <ul>
                  <li>Single-marker map colored by priority tier</li>
                  <li>Department and field crew assignment</li>
                  <li>Side-by-side evidence review and audit log</li>
                </ul>
                <div className="acts">
                  <Link className="btn g" to={adminTarget}>
                    {isSignedIn && role === 'admin' ? 'Open Admin Queue' : 'Officer Log In'}
                  </Link>
                </div>
              </article>

              <article className="card pt">
                <div className="top">
                  <span className="ib">
                    <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M4 17h16M6 17a6 6 0 0 1 12 0M12 7v4" />
                    </svg>
                  </span>
                  <span className="pill">Task-scoped</span>
                </div>
                <h3>Field worker crew</h3>
                <p>
                  See only the tasks assigned to your crew, mark work in progress and upload repair
                  photos.
                </p>
                <ul>
                  <li>Focused list of assigned ward jobs only</li>
                  <li>One-tap Start Work and after-photo upload</li>
                  <li>Clear feedback if proof is flagged suspicious</li>
                </ul>
                <div className="acts">
                  <Link className="btn g" to={workerTarget}>
                    {isSignedIn && role === 'worker' ? 'Open Worker Tasks' : 'Worker Log In'}
                  </Link>
                </div>
              </article>
            </div>

            <LiveComplaintTracker signUpPath={reportTarget} reportPath={reportTarget} />
          </div>
        </section>

        <section id="security">
          <div className="wrap">
            <span className="eyebrow">Security &amp; reliability</span>
            <h2 className="h2" style={{ maxWidth: '21ch' }}>
              Built for privacy, auditability, and real-world failure modes.
            </h2>
            <p className="lead">
              Designed to protect citizen privacy and give municipal teams clear, auditable control
              from intake to closure.
            </p>

            <div className="secg">
              {SECURITY_CARDS.map((card) => (
                <article key={card.title} className="card sc">
                  <span className="ib">{card.icon}</span>
                  <h3>{card.title}</h3>
                  <p>{card.desc}</p>
                  <details>
                    <summary>Learn more +</summary>
                    <p>{card.detail}</p>
                  </details>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="cta">
          <div className="wrap">
            <div className="ctab">
              <div>
                <h2>Ready to report an issue or access your ward console?</h2>
                <p>
                  Create a citizen account in seconds, or log in with your assigned municipal role.
                </p>
              </div>
              <div className="row">
                {isLoaded && isSignedIn ? (
                  <Link className="btn p" to={homePath || '/report'}>
                    Open Workspace
                  </Link>
                ) : (
                  <>
                    <Link className="btn p" to="/sign-up">
                      Sign Up Free
                    </Link>
                    <Link className="btn g" to="/sign-in">
                      Log In
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer>
        <div className="wrap">
          <div className="fg">
            <div>
              <a className="logo" href="#top">
                <LogoMark />
              </a>
              <p>
                Evidence-backed municipal issue reporting, duplicate grouping and verified field
                resolution.
              </p>
            </div>

            <div>
              <h5>Access</h5>
              <ul>
                <li>
                  <Link to="/sign-in">Log In</Link>
                </li>
                <li>
                  <Link to="/sign-up">Sign Up</Link>
                </li>
                <li>
                  <Link to={reportTarget}>Report Issue</Link>
                </li>
              </ul>
            </div>

            <div>
              <h5>Overview</h5>
              <ul>
                <li>
                  <a href="#intake">Intake &amp; Grouping</a>
                </li>
                <li>
                  <a href="#steps">6-Step Loop</a>
                </li>
                <li>
                  <a href="#portals">Role Portals</a>
                </li>
                <li>
                  <a href="#security">Security &amp; AI</a>
                </li>
              </ul>
            </div>

            <div>
              <h5>Workspaces</h5>
              <ul>
                <li>
                  <Link to={myIssuesTarget}>My Issues</Link>
                </li>
                <li>
                  <Link to={adminTarget}>Officer Queue</Link>
                </li>
                <li>
                  <Link to={workerTarget}>Worker Tasks</Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="fb">
            <span>© 2026 CivicPulse AI · Team Code Breakers</span>
            <span>No public exposure of reporter identity or private coordinates.</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
