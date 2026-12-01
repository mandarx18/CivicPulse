import { useState } from 'react'
import { Link } from 'react-router-dom'
import { apiRequest } from '../api/client'
import {
  DUPLICATE_CANDIDATES,
  ISSUE_CREWS,
  ISSUE_STATUS_META,
  ISSUE_TYPE_LABELS,
  SAMPLE_CIVIC_ISSUES,
  TRACKER_STEPS,
  getScoreTier,
} from '../features/landingData'

export function PrioritySimulatorSection() {
  const [severity, setSeverity] = useState(4)
  const [reporters, setReporters] = useState(5)
  const [waitingDays, setWaitingDays] = useState(3)

  const sevPoints = (severity / 5) * 40
  const repPoints = (Math.min(reporters, 10) / 10) * 30
  const waitPoints = (Math.min(waitingDays, 7) / 7) * 30
  const totalScore = sevPoints + repPoints + waitPoints
  const tier = getScoreTier(totalScore)

  return (
    <section id="priority" className="onink">
      <div className="wrap sgrid">
        <div>
          <span className="eyebrow">Interactive priority triage</span>
          <h2 className="h2">Every issue ranked by a clear, auditable rule.</h2>
          <p className="lead">
            No hidden black-box sorting. Ward queues combine issue severity, how many citizens
            reported the same site, and how long it has waited.
          </p>
          <div className="flow" aria-label="Status lifecycle">
            <span className="pill">Reported</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 6l6 6-6 6" />
            </svg>
            <span className="pill">Assigned</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 6l6 6-6 6" />
            </svg>
            <span className="pill" style={{ color: '#8DB4FF', borderColor: '#2F4F8F' }}>
              In Progress
            </span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 6l6 6-6 6" />
            </svg>
            <span className="pill" style={{ color: '#FFB27A', borderColor: '#8A4A1F' }}>
              Verification
            </span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 6l6 6-6 6" />
            </svg>
            <span className="pill" style={{ color: '#6EE09A', borderColor: '#1F6B3C' }}>
              Resolved
            </span>
          </div>
        </div>

        <div className="sim">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <span className="eyebrow">40 : 30 : 30 live score</span>
            <span
              className="pill"
              style={{
                color: tier.color,
                borderColor: `${tier.color}66`,
                background: `${tier.color}14`,
              }}
            >
              {tier.label} tier
            </span>
          </div>

          <div className="score" style={{ marginTop: 22 }}>
            <div>
              <small>Computed queue score</small>
              <br />
              <b>{totalScore.toFixed(1)}</b> <small>/ 100</small>
            </div>
            <small style={{ textAlign: 'right' }}>
              Normal &lt; 50
              <br />
              High 50–74 · Critical ≥ 75
            </small>
          </div>

          <div className="bar">
            <i style={{ width: `${totalScore}%`, background: tier.color }} />
          </div>

          <div className="ctl">
            <label htmlFor="sv">
              Severity (40% weight) <span>{severity}/5 → {sevPoints.toFixed(0)} pts</span>
            </label>
            <input
              type="range"
              id="sv"
              min="1"
              max="5"
              step="1"
              value={severity}
              onChange={(e) => setSeverity(Number(e.target.value))}
            />
            <small>Level 4: major health or safety concern</small>
          </div>

          <div className="ctl">
            <label htmlFor="rp">
              Unique reporters (30%, cap 10){' '}
              <span>
                {reporters} citizens → {repPoints.toFixed(0)} pts
              </span>
            </label>
            <input
              type="range"
              id="rp"
              min="1"
              max="12"
              step="1"
              value={reporters}
              onChange={(e) => setReporters(Number(e.target.value))}
            />
          </div>

          <div className="ctl">
            <label htmlFor="wd">
              Waiting days (30%, cap 7){' '}
              <span>
                {waitingDays} days → {waitPoints.toFixed(1)} pts
              </span>
            </label>
            <input
              type="range"
              id="wd"
              min="0"
              max="10"
              step="1"
              value={waitingDays}
              onChange={(e) => setWaitingDays(Number(e.target.value))}
            />
          </div>
        </div>
      </div>
    </section>
  )
}

export function DuplicateGroupingWidget() {
  const [linkedMap, setLinkedMap] = useState({})

  return (
    <div>
      {DUPLICATE_CANDIDATES.map((cand) => {
        const isLinked = Boolean(linkedMap[cand.id])
        return (
          <div key={cand.id} className="cand">
            <div className="t">
              <span>
                {cand.id} · {cand.distance}
              </span>
              <b>{cand.title}</b>
            </div>
            <div className="m">
              <em>{cand.match}% match</em>
              <u>
                <i style={{ width: `${cand.match}%` }} />
              </u>
            </div>
            <button
              type="button"
              className={isLinked ? 'ok' : ''}
              onClick={() => setLinkedMap((prev) => ({ ...prev, [cand.id]: !prev[cand.id] }))}
            >
              {isLinked ? 'Linked ✓' : 'Link'}
            </button>
          </div>
        )
      })}
    </div>
  )
}

function StreetSceneSvg({ after }) {
  const buildings = []
  for (let i = 0; i < 9; i += 1) {
    const hOffset = (i % 3) * 10
    const windows = []
    for (let j = 0; j < 4; j += 1) {
      windows.push(
        <rect
          key={j}
          x={24 + i * 52 + (j % 2) * 14}
          y={84 + hOffset + Math.floor(j / 2) * 18}
          width="6"
          height="8"
          fill={(i + j) % 3 ? '#2b6cb0' : '#fbbf24'}
          opacity="0.85"
        />
      )
    }
    buildings.push(
      <g key={i}>
        <rect x={18 + i * 52} y={74 + hOffset} width="34" height={70 - hOffset} fill="#0d1a35" />
        {windows}
      </g>
    )
  }

  const gradId = after ? 'cp-sky-after' : 'cp-sky-before'

  return (
    <svg viewBox="0 0 480 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0c1830" />
          <stop offset="1" stopColor="#27456f" />
        </linearGradient>
      </defs>
      <rect width="480" height="300" fill={`url(#${gradId})`} />
      {buildings}
      <rect y="144" width="480" height="156" fill="#1b2335" />
      <polygon points="-40,300 520,300 340,150 140,150" fill="#2b3447" />
      <polygon points="-40,300 0,300 150,150 140,150" fill="#3a4559" />
      <polygon points="480,300 520,300 340,150 330,150" fill="#3a4559" />
      <g fill="#E5B93C">
        <polygon points="236,290 244,290 242,262 238,262" />
        <polygon points="238,252 242,252 241,232 239,232" opacity="0.9" />
        <polygon points="239,222 241,222 240.6,208 239.4,208" opacity="0.8" />
        <polygon points="239.4,200 240.6,200 240.4,190 239.6,190" opacity="0.7" />
      </g>
      {after ? (
        <>
          <ellipse cx="240" cy="236" rx="64" ry="19" fill="#3a4357" />
          <ellipse cx="240" cy="234" rx="58" ry="15" fill="#434e63" />
          <ellipse cx="226" cy="231" rx="26" ry="5" fill="#fff" opacity="0.07" />
          <circle cx="240" cy="236" r="16" fill="#16A34A" />
          <path
            d="M232 236l6 6 11-12"
            stroke="#fff"
            strokeWidth="3.5"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <ellipse cx="240" cy="236" rx="64" ry="19" fill="#0a0e17" />
          <path
            d="M180 232l-22-9M300 232l24-12M240 216l2-18M200 246l-16 12"
            stroke="#0a0e17"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <ellipse
            cx="240"
            cy="236"
            rx="64"
            ry="19"
            fill="none"
            stroke="#4a566e"
            strokeWidth="2.5"
            strokeDasharray="14 7"
          />
          <g transform="translate(332 222)">
            <path d="M0 0l12 0-3 -34h-6z" fill="#F97316" />
            <rect x="-2" y="0" width="16" height="4" fill="#C2570C" />
            <rect x="2" y="-18" width="8" height="5" fill="#fff" />
          </g>
        </>
      )}
    </svg>
  )
}

export function BeforeAfterCompare() {
  const [sliderPos, setSliderPos] = useState(50)

  return (
    <div className="ba" style={{ '--pos': `${sliderPos}%` }}>
      <div>
        <StreetSceneSvg after={false} />
      </div>
      <div className="aft">
        <StreetSceneSvg after />
      </div>
      <span className="tag tb">BEFORE · HAZARD</span>
      <span className="tag ta">AFTER · VERIFIED</span>
      <div className="hd" />
      <input
        type="range"
        min="2"
        max="98"
        value={sliderPos}
        onChange={(e) => setSliderPos(Number(e.target.value))}
        aria-label="Compare before and after photo"
      />
    </div>
  )
}

const API_STATUS_TO_TRACKER = {
  new: { s: 'pending', step: 0 },
  assigned: { s: 'progress', step: 1 },
  pending_verify: { s: 'progress', step: 3 },
  closed: { s: 'resolved', step: 4 },
  reopened: { s: 'pending', step: 0 },
}

const API_CAT_TO_TYPE = {
  pothole: 'pothole',
  road_damage: 'pothole',
  garbage_overflow: 'garbage',
  illegal_dumping: 'garbage',
  waterlogging: 'drainage',
  sewage: 'drainage',
  streetlight: 'light',
  other: 'pothole',
}

export function LiveComplaintTracker({ signUpPath = '/sign-up', reportPath = '/report' }) {
  const [inputCode, setInputCode] = useState('CP-1042')
  const [errorMsg, setErrorMsg] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(() => SAMPLE_CIVIC_ISSUES.find((d) => d.id === 'CP-1042'))

  const lookupCode = async (rawCode) => {
    const clean = rawCode.trim()
    setErrorMsg('')
    if (!clean) {
      setErrorMsg('Enter a tracking code, for example CP-1042.')
      return
    }

    const upper = clean.toUpperCase()
    const sample = SAMPLE_CIVIC_ISSUES.find((d) => d.id === upper)
    if (sample) {
      setLoading(true)
      setTimeout(() => {
        setResult(sample)
        setLoading(false)
      }, 260)
      return
    }

    // Also support live CivicPulse ticket UUIDs via GET /api/reports/track/:token
    if (/^[0-9a-f-]{36}$/i.test(clean)) {
      setLoading(true)
      try {
        const data = await apiRequest(`/reports/track/${encodeURIComponent(clean)}`)
        const issue = data?.issues || {}
        const mapped = API_STATUS_TO_TRACKER[issue.status] || API_STATUS_TO_TRACKER.new
        const typeKey = API_CAT_TO_TYPE[issue.category] || 'pothole'
        const verification = issue.verifications?.[0]
        setResult({
          id: clean.slice(0, 8).toUpperCase(),
          t: typeKey,
          s: mapped.s,
          title: `${ISSUE_TYPE_LABELS[typeKey] || 'Civic'} report`,
          loc: issue.ward_name_or_number || 'Ward triage queue',
          ward: issue.ward_name_or_number || 'Assigned',
          rep: issue.report_count || 1,
          score: Number(issue.priority_score || 50),
          step: mapped.step,
          date: new Date(data.created_at).toLocaleDateString(undefined, {
            month: 'short',
            day: '2-digit',
          }),
          afterNote: verification?.verdict
            ? `Verification: ${verification.verdict}`
            : mapped.s === 'resolved'
              ? 'Verified closure'
              : 'Awaiting after-photo',
        })
      } catch {
        setErrorMsg('We couldn’t find that tracking code. Try CP-1042 or a valid ticket UUID.')
      } finally {
        setLoading(false)
      }
      return
    }

    setErrorMsg('We couldn’t find that code. Try CP-1042.')
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    void lookupCode(inputCode)
  }

  const times = ['Dec 01, 09:14 AM', 'Dec 01, 09:42 AM', 'Dec 01, 11:20 AM', 'Pending', 'Pending']

  return (
    <div className="trk">
      <div>
        <span className="eyebrow">Live complaint tracker</span>
        <h3>Track any complaint in seconds</h3>
        <p className="lead" style={{ fontSize: 16 }}>
          Enter a sample code or live ticket token to see where a report stands. No login needed.
        </p>
        <form className="srch" onSubmit={handleSubmit}>
          <input
            id="trk"
            aria-label="Tracking code"
            placeholder="e.g. CP-1042"
            value={inputCode}
            onChange={(e) => setInputCode(e.target.value)}
            autoComplete="off"
          />
          <button className="btn n" type="submit">
            Track
          </button>
        </form>
        <div className="err" role="status">
          {errorMsg}
        </div>
        <div className="chips">
          <small>Sample codes:</small>
          {['CP-1038', 'CP-1039', 'CP-1041', 'CP-1042'].map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => {
                setInputCode(code)
                void lookupCode(code)
              }}
            >
              {code}
            </button>
          ))}
        </div>
      </div>

      <div aria-live="polite">
        {loading ? (
          <div className="skel" />
        ) : (
          result && (() => {
            const st = ISSUE_STATUS_META[result.s]
            const tr = getScoreTier(result.score)
            const afterText =
              result.afterNote ||
              (result.s === 'resolved'
                ? 'Verified within 12m of the site'
                : 'Awaiting after-photo')

            return (
              <div className="res">
                <div className="hd">
                  <div>
                    <span className="sub">
                      {result.id} · {ISSUE_TYPE_LABELS[result.t]}
                    </span>
                    <h4>{result.title}</h4>
                  </div>
                  <span className={`pill ${st.className}`}>
                    <i className="dot" />
                    {st.label}
                  </span>
                </div>

                <div className="sub" style={{ marginTop: 10 }}>
                  {result.loc} · {result.rep} unique reporters linked
                </div>

                <div className="tline">
                  {TRACKER_STEPS.map((label, idx) => {
                    let cls = idx < result.step ? 'd' : idx === result.step ? 'c' : 'f'
                    if (result.s === 'resolved') cls = 'd'
                    return (
                      <div key={label} className={cls}>
                        {label}
                        <span>
                          {cls === 'f' ? 'Pending' : idx < 3 ? times[idx] : 'Dec 01, 04:05 PM'}
                        </span>
                      </div>
                    )
                  })}
                </div>

                <div className="facts">
                  <div>
                    <small>Priority score</small>
                    <b>{result.score.toFixed(1)}</b>{' '}
                    <span style={{ color: tr.color, fontWeight: 600 }}>{tr.label}</span>
                  </div>
                  <div>
                    <small>Assigned</small>
                    <b>{ISSUE_CREWS[result.t]}</b>
                  </div>
                  <div>
                    <small>Estimated fix</small>
                    <b>{result.s === 'resolved' ? 'Completed' : 'by Thu, 5 Dec'}</b>
                  </div>
                  <div>
                    <small>After photo</small>
                    <b>{afterText}</b>
                  </div>
                </div>

                <div className="rcta">
                  <Link className="btn n sm" to={signUpPath}>
                    Sign Up to get updates
                  </Link>
                  <Link className="btn g sm" to={reportPath}>
                    Report a similar issue
                  </Link>
                </div>
              </div>
            )
          })()
        )}
      </div>
    </div>
  )
}
