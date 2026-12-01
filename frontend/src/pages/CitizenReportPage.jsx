import { useCallback, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CopyCheck,
  Cpu,
  FileText,
  Loader2,
  Send,
} from 'lucide-react'
import { CitizenDashboardLayout } from '../components/CitizenDashboardLayout'
import { LiveCameraUpload } from '../components/LiveCameraUpload'
import { LiveGpsAttendance } from '../components/LiveGpsAttendance'
import { useCivicAuth } from '../auth/authContext'
import { analyzeImageFileScreenForensics } from '../features/livenessCheck'
import { ISSUE_CATEGORIES, SEVERITY_RUBRIC } from '../features/priority'
import { analyzeCitizenReport, submitCitizenReport } from '../features/citizenStore'

const ALL_CATEGORIES = [
  ...ISSUE_CATEGORIES,
  {
    id: 'other',
    label: 'Other Civic Hazard',
    defaultSeverity: 2,
    department: 'General Municipal Operations',
    description: 'Other localized public nuisance or infrastructure concern.',
  },
]

export function CitizenReportPage() {
  const { mode, getToken } = useCivicAuth()
  const isClerkMode = mode === 'clerk'

  const [file, setFile] = useState(null)
  const [captureMeta, setCaptureMeta] = useState(null)
  const [location, setLocation] = useState(null)
  const [description, setDescription] = useState('')

  const [analyzing, setAnalyzing] = useState(false)
  const [analysisDraft, setAnalysisDraft] = useState(null)
  const [selectedCategory, setSelectedCategory] = useState('')
  const [duplicateChoice, setDuplicateChoice] = useState(null) // null = new issue, or incident_id

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submittedResult, setSubmittedResult] = useState(null)
  const [photoForensics, setPhotoForensics] = useState(null)
  const captureSeqRef = useRef(0)

  const handleFileChange = useCallback((nextFile, nextMeta) => {
    const seq = ++captureSeqRef.current
    setFile(nextFile)
    setCaptureMeta(nextMeta)
    setPhotoForensics(null)
    // Changing image invalidates existing draft per PRD
    setAnalysisDraft(null)
    setDuplicateChoice(null)
    setSubmitError('')
    setSubmittedResult(null)
    if (nextFile) {
      void analyzeImageFileScreenForensics(nextFile).then((result) => {
        if (captureSeqRef.current === seq) {
          setPhotoForensics(result)
        }
      })
    }
  }, [])

  const handleLocationChange = useCallback((nextLoc) => {
    setLocation(nextLoc)
    // Changing location invalidates existing draft per PRD
    setAnalysisDraft(null)
    setDuplicateChoice(null)
    setSubmitError('')
  }, [])

  const handleAnalyze = async () => {
    if (!file || !location) {
      setSubmitError('Capture a live photo and lock GPS/map location before analyzing.')
      return
    }
    setSubmitError('')
    setAnalyzing(true)
    try {
      const result = await analyzeCitizenReport({
        file,
        lat: location.lat,
        lng: location.lng,
        accuracy: location.accuracy,
        locationSource: location.source,
        description,
        lightChallenge: captureMeta?.livenessCheck || null,
        getToken,
        isClerkMode,
      })
      setAnalysisDraft(result)
      if (result.category) {
        setSelectedCategory(result.category)
      } else if (!selectedCategory) {
        setSelectedCategory('pothole')
      }
    } catch (err) {
      setSubmitError(err?.message || 'Unable to analyze report right now. Please try again.')
    } finally {
      setAnalyzing(false)
    }
  }

  const isNonCivicIssue = Boolean(
    analysisDraft &&
      analysisDraft.ai_available !== false &&
      (analysisDraft.is_civic_issue === false ||
        /\b(does not depict|do not depict|not depict any civic|no identifiable civic|does not show any civic|not a civic|no civic (infrastructure )?issue|unrelated to (public )?civic)\b/i.test(
          analysisDraft.reason || ''
        ))
  )

  const isMotionGeometryBlocked = Boolean(
    (file && captureMeta?.motionChallenge && captureMeta.motionChallenge.passed === false) ||
      analysisDraft?.motion_geometry_valid === false
  )

  const isScreenReplayBlocked = Boolean(
    captureMeta?.livenessCheck?.suspicionLevel === 'high' ||
      photoForensics?.isFakeScreenPhoto ||
      analysisDraft?.is_screen_replay ||
      isMotionGeometryBlocked
  )

  const isScreenReplayWarning = Boolean(
    !isScreenReplayBlocked &&
      (captureMeta?.livenessCheck?.suspicionLevel === 'suspect' ||
        photoForensics?.suspicionLevel === 'suspect' ||
        analysisDraft?.screen_replay_warning)
  )

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submitting) return

    if (!file) {
      setSubmitError('Please capture a live photo using the camera first.')
      return
    }
    if (!location) {
      setSubmitError('Please capture live GPS attendance or place a manual pin on the map.')
      return
    }
    if (!analysisDraft) {
      setSubmitError('Run "Analyze & Check Nearby Duplicates" first before submitting.')
      return
    }
    if (isNonCivicIssue) {
      setSubmitError(
        'This photo does not depict a civic infrastructure issue. Capture a valid civic issue photo and re-analyze to unlock submission.'
      )
      return
    }
    if (isScreenReplayBlocked) {
      setSubmitError(
        photoForensics?.isFakeScreenPhoto
          ? photoForensics.summary
          : 'Screen glare, flat display, or replay detected. Retake a genuine on-site live photo without pointing at another screen.'
      )
      return
    }
    if (!selectedCategory) {
      setSubmitError('Select an issue category.')
      return
    }

    setSubmitError('')
    setSubmitting(true)
    try {
      const res = await submitCitizenReport({
        draftId: analysisDraft.draft_id,
        draftToken: analysisDraft.draft_token || null,
        category: selectedCategory,
        duplicateIncidentId: duplicateChoice,
        file,
        lat: location.lat,
        lng: location.lng,
        accuracy: location.accuracy,
        locationSource: location.source,
        description,
        lightChallenge: captureMeta?.livenessCheck || null,
        getToken,
        isClerkMode,
      })
      setSubmittedResult(res)
    } catch (err) {
      setSubmitError(err?.message || 'Submission failed. Please retry.')
    } finally {
      setSubmitting(false)
    }
  }

  const activeCategoryMeta = ALL_CATEGORIES.find((c) => c.id === selectedCategory)
  const suggestedSeverity =
    analysisDraft?.severity_suggestion ?? activeCategoryMeta?.defaultSeverity ?? 3

  return (
    <CitizenDashboardLayout>
      {/* Hero-style Page Header */}
      <div className="mb-5 flex flex-col justify-between gap-4 border-b-2 border-[#0E1116] pb-5 sm:mb-7 sm:flex-row sm:items-end sm:pb-6">
        <div className="min-w-0">
          <span className="cp-live">
            <i />
            Citizen Portal · Page 1
          </span>
          <h1 className="mt-3 text-[26px] font-black leading-[1.1] tracking-tight text-[#0E1116] sm:mt-4 sm:text-4xl">
            Live Camera Report &amp; <span className="cp-hl">GPS attendance</span>.
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#3A4352] sm:mt-2.5 sm:text-[15px]">
            Capture live photo evidence, verify your GPS attendance coordinates, check for 50m
            duplicates, and submit straight to ward triage.
          </p>
        </div>

        <Link to="/my-issues" className="cp-btn g sm w-full shrink-0 sm:w-auto">
          View Reported Issue Status
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {submittedResult && (
        <div
          role="status"
          className="cp-card raised mb-6 bg-[#E6F7EC] p-4 text-[#0E1116] sm:mb-7 sm:p-5"
        >
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#0E1116] bg-[#FFD60A] text-[#0E1116]">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-display text-base font-black">
                  {submittedResult.linked
                    ? 'Linked to Existing Nearby Incident'
                    : 'Civic Issue Report Submitted'}
                </p>
                <p className="mt-1 text-xs text-[#0F7A38]">
                  Tracking Code:{' '}
                  <span className="break-all rounded-md border border-[#0E1116] bg-white px-2 py-0.5 font-mono font-bold text-[#0E1116]">
                    {submittedResult.tracking_code}
                  </span>{' '}
                  · Current Status: <strong>{submittedResult.status}</strong>
                  {submittedResult.source === 'local-demo' && ' · Saved as DEMO RECORD'}
                </p>
              </div>
            </div>
            <Link to="/my-issues" className="cp-btn p sm w-full shrink-0 sm:w-auto">
              Track Status on Page 2
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid gap-5 sm:gap-6 lg:grid-cols-12">
        {/* Left column: Live Camera + Live GPS Attendance */}
        <div className="cp-child-surface min-w-0 space-y-5 sm:space-y-6 lg:col-span-7">
          <LiveCameraUpload
            file={file}
            captureMeta={captureMeta}
            onChange={handleFileChange}
            enableLightChallenge
          />
          <LiveGpsAttendance
            location={location}
            onLocationChange={handleLocationChange}
          />
        </div>

        {/* Right column: Description, AI Analysis, Duplicate Dialog, Submit */}
        <div className="min-w-0 space-y-5 sm:space-y-6 lg:col-span-5">
          <section
            aria-labelledby="details-submit-heading"
            className="cp-card raised lg:sticky lg:top-36"
          >
            <div className="cp-hazard-bar" aria-hidden="true" />
            <div className="p-4 sm:p-6">
              <span className="cp-eyebrow">
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                Step 3 · Category, Duplicates &amp; Submit
              </span>
              <h2
                id="details-submit-heading"
                className="mt-3 text-xl font-black text-[#0E1116]"
              >
                Classify &amp; Verify Nearby Issues
              </h2>

              <div className="mt-4">
                <div className="flex items-center justify-between">
                  <label htmlFor="issue-description" className="text-xs font-bold text-[#0E1116]">
                    Optional Description
                  </label>
                  <span className="font-mono text-[11px] font-medium text-[#566070]">
                    {description.length} / 1000
                  </span>
                </div>
                <textarea
                  id="issue-description"
                  rows={3}
                  maxLength={1000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe landmark, obstruction, or safety risk (optional)..."
                  className="mt-1.5 w-full rounded-xl border-2 border-[#D9DFE7] bg-[#FAFBFC] px-3.5 py-2.5 text-sm text-[#0E1116] placeholder:text-[#566070] focus:border-[#0E1116] focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={handleAnalyze}
                disabled={!file || !location || analyzing || photoForensics?.isFakeScreenPhoto}
                className="cp-btn g mt-4 w-full"
              >
                {analyzing ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Cpu className="h-4 w-4 text-[#0E1116]" aria-hidden="true" />
                )}
                {analyzing ? 'Analyzing Photo & 50m Radius...' : 'Analyze Photo & Check Duplicates'}
              </button>

              {photoForensics?.supported && !analysisDraft && (
                <div
                  role={photoForensics.isFakeScreenPhoto ? 'alert' : undefined}
                  className={`mt-3 rounded-xl border-2 p-3 text-xs ${
                    photoForensics.isFakeScreenPhoto
                      ? 'border-[#E5392F] bg-[#FEF2F2] text-[#7F1D1D]'
                      : photoForensics.suspicionLevel === 'suspect'
                        ? 'border-[#F97316] bg-[#FFF0E3] text-[#7C2D12]'
                        : 'border-[#0F7A38] bg-[#E6F7EC] text-[#0E1116]'
                  }`}
                >
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider">
                    Citizen Photo Source Check ·{' '}
                    {photoForensics.isFakeScreenPhoto
                      ? 'Fake Screen Photo Blocked'
                      : photoForensics.suspicionLevel === 'suspect'
                        ? 'Mild Screen Reflection Cues'
                        : 'Real Outdoor Capture Verified'}{' '}
                    ({photoForensics.score}/100)
                  </p>
                  <p className="mt-1 leading-relaxed">{photoForensics.summary}</p>
                </div>
              )}

              {(!file || !location) && (
                <p className="mt-2.5 text-center font-mono text-[11px] text-[#566070]">
                  Complete Step 1 (Photo) and Step 2 (GPS/Map Pin) to enable analysis.
                </p>
              )}

              {/* Analysis Results + Manual Category Confirmation */}
              {analysisDraft && (
                <div className="mt-5 space-y-4 border-t-2 border-dashed border-[#D9DFE7] pt-5">
                  <div
                    role={isNonCivicIssue ? 'alert' : undefined}
                    className={`rounded-xl border-2 p-3.5 text-xs ${
                      isNonCivicIssue
                        ? 'border-[#E5392F] bg-[#FEF2F2] text-[#7F1D1D]'
                        : analysisDraft.source === 'api' && analysisDraft.ai_available !== false
                          ? 'border-[#0E1116] bg-[#FFF4B0]/60 text-[#0E1116]'
                          : 'border-[#F97316] bg-[#FFF0E3] text-[#7C2D12]'
                    }`}
                  >
                    <p className="font-display text-[13px] font-extrabold">
                      {isNonCivicIssue
                        ? 'Not a Civic Infrastructure Issue — Submission Blocked'
                        : analysisDraft.source === 'api' && analysisDraft.ai_available !== false
                          ? 'CLIP Category Suggestion'
                          : 'AI Unavailable — Manual Category Mode'}
                    </p>
                    <p className="mt-1 leading-relaxed">{analysisDraft.reason}</p>
                    {isNonCivicIssue && (
                      <p className="mt-2 font-bold text-[#991B1B]">
                        Retake a live photo of an actual civic issue (pothole, garbage, waterlogging,
                        streetlight, road damage, or sewage) and re-analyze to unlock submission.
                      </p>
                    )}
                  </div>

                  {(analysisDraft.depth_analysis ||
                    (analysisDraft.depth_score !== null &&
                      analysisDraft.depth_score !== undefined)) && (() => {
                    const depthPct =
                      analysisDraft.depth_score !== null &&
                      analysisDraft.depth_score !== undefined
                        ? Math.max(0, Math.min(100, Number(analysisDraft.depth_score)))
                        : null
                    const isFlatAi = analysisDraft.is_flat_replay || (depthPct !== null && depthPct <= 30)
                    return (
                      <div
                        className={`rounded-xl border-2 p-3 text-xs ${
                          isFlatAi
                            ? 'border-[#E5392F] bg-[#FEF2F2] text-[#7F1D1D]'
                            : 'border-[#D9DFE7] bg-[#F8F9FB] text-[#0E1116]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#566070]">
                            AI Image 3D Depth Detector
                          </p>
                          {depthPct !== null && (
                            <span
                              className={`rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-bold ${
                                isFlatAi
                                  ? 'border-[#E5392F] bg-white text-[#991B1B]'
                                  : 'border-[#0F7A38] bg-[#E6F7EC] text-[#0F7A38]'
                              }`}
                            >
                              Depth {depthPct}/100 ({isFlatAi ? 'Flat 2D Surface' : '3D Real Depth'})
                            </span>
                          )}
                        </div>
                        {depthPct !== null && (
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#D9DFE7]">
                            <div
                              className={`h-full ${isFlatAi ? 'bg-[#E5392F]' : 'bg-[#15A34A]'}`}
                              style={{ width: `${depthPct}%` }}
                            />
                          </div>
                        )}
                        {analysisDraft.depth_layers && (
                          <p className="mt-1.5 font-mono text-[11px] font-semibold text-[#0E1116]">
                            Scene Planes: {analysisDraft.depth_layers}
                          </p>
                        )}
                        {analysisDraft.depth_analysis && (
                          <p className="mt-1 leading-relaxed text-[#3A4352]">
                            {analysisDraft.depth_analysis}
                          </p>
                        )}
                      </div>
                    )
                  })()}

                  {analysisDraft.motion_geometry_reason && (
                    <div
                      className={`rounded-xl border-2 p-3 text-xs ${
                        analysisDraft.motion_geometry_valid === false
                          ? 'border-[#E5392F] bg-[#FEF2F2] text-[#7F1D1D]'
                          : 'border-[#0F7A38] bg-[#E6F7EC] text-[#0E1116]'
                      }`}
                    >
                      <p className="font-mono text-[11px] font-bold uppercase tracking-wider">
                        AI Movement &amp; Scene Geometry Verification
                        {analysisDraft.observed_direction &&
                          ` · Observed: ${String(analysisDraft.observed_direction).toUpperCase()}`}
                      </p>
                      <p className="mt-1 leading-relaxed">
                        {analysisDraft.motion_geometry_reason}
                      </p>
                    </div>
                  )}

                  {photoForensics?.supported && (
                    <div
                      className={`rounded-xl border-2 p-3 text-xs ${
                        photoForensics.isFakeScreenPhoto
                          ? 'border-[#E5392F] bg-[#FEF2F2] text-[#7F1D1D]'
                          : photoForensics.suspicionLevel === 'suspect'
                            ? 'border-[#F97316] bg-[#FFF0E3] text-[#7C2D12]'
                            : 'border-[#0F7A38] bg-[#E6F7EC] text-[#0E1116]'
                      }`}
                    >
                      <p className="font-mono text-[11px] font-bold uppercase tracking-wider">
                        Citizen Photo Source Forensics ·{' '}
                        {photoForensics.isFakeScreenPhoto
                          ? 'Fake Screen Photo Blocked'
                          : photoForensics.suspicionLevel === 'suspect'
                            ? 'Screen Glare Warning'
                            : 'Genuine Real Scene Verified'}{' '}
                        (Score {photoForensics.score}/100)
                      </p>
                      <p className="mt-1 leading-relaxed">{photoForensics.summary}</p>
                    </div>
                  )}

                  {isScreenReplayBlocked && (
                    <div
                      role="alert"
                      className="rounded-xl border-2 border-[#E5392F] bg-[#FEF2F2] p-3.5 text-xs text-[#7F1D1D]"
                    >
                      <p className="font-display text-[13px] font-extrabold">
                        {isMotionGeometryBlocked
                          ? 'Scene Movement / Geometry Check Failed — Submission Blocked'
                          : 'Screen Display Replay Detected — Submission Blocked'}
                      </p>
                      <p className="mt-1 leading-relaxed">
                        {photoForensics?.isFakeScreenPhoto
                          ? photoForensics.summary
                          : analysisDraft?.motion_geometry_reason ||
                            analysisDraft?.replay_reason ||
                            analysisDraft?.depth_analysis ||
                            captureMeta?.livenessCheck?.summary ||
                            '3-second camera movement, depth consistency, or AI inspection flagged a non-physical or static scene.'}
                      </p>
                      <p className="mt-2 font-bold text-[#991B1B]">
                        Retake a genuine 3-second moving live camera sequence directly outdoors to
                        unlock submission.
                      </p>
                    </div>
                  )}

                  {isScreenReplayWarning && (
                    <div
                      role="status"
                      className="rounded-xl border-2 border-[#F97316] bg-[#FFF0E3] p-3.5 text-xs text-[#7C2D12]"
                    >
                      <p className="font-display text-[13px] font-extrabold">
                        Possible Screen Replay Warning (Officer Review Flagged)
                      </p>
                      <p className="mt-1 leading-relaxed">
                        {analysisDraft?.replay_reason ||
                          'AI vision flagged mild screen-like indicators. You may still submit, and the Ward Officer will see this report flagged for review.'}
                      </p>
                    </div>
                  )}

                  {!isNonCivicIssue && !isScreenReplayBlocked && (
                    <>
                      <div>
                        <label htmlFor="category-select" className="block text-xs font-bold text-[#0E1116]">
                          Confirm Issue Category
                        </label>
                        <select
                          id="category-select"
                          value={selectedCategory}
                          onChange={(e) => setSelectedCategory(e.target.value)}
                          className="mt-1.5 block min-h-[46px] w-full rounded-xl border-2 border-[#0E1116] bg-white px-3 py-2 text-sm font-bold text-[#0E1116]"
                        >
                          {ALL_CATEGORIES.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.label}
                            </option>
                          ))}
                        </select>
                        <p className="mt-1.5 text-[11.5px] text-[#566070]">
                          Suggested rule-based severity:{' '}
                          <strong className="text-[#0E1116]">
                            {suggestedSeverity}/5 ({SEVERITY_RUBRIC[suggestedSeverity]})
                          </strong>{' '}
                          — confirmed by ward officer.
                        </p>
                      </div>

                      {/* 50m Duplicate Candidates */}
                      <div className="rounded-xl border-2 border-[#D9DFE7] bg-[#F8F9FB] p-4">
                        <div className="flex items-center gap-2 text-xs font-extrabold text-[#0E1116]">
                          <CopyCheck className="h-4 w-4 text-[#0E1116]" aria-hidden="true" />
                          <span>
                            50m Duplicate Check ({analysisDraft.candidates?.length || 0} candidate
                            {analysisDraft.candidates?.length === 1 ? '' : 's'})
                          </span>
                        </div>

                        {analysisDraft.candidates?.length > 0 ? (
                          <div className="mt-3 space-y-2.5">
                            <p className="text-[11.5px] text-[#566070]">
                              Confirm if your photo matches an active nearby incident, or keep as a separate
                              report:
                            </p>
                            {analysisDraft.candidates.map((cand) => (
                              <label
                                key={cand.incident_id}
                                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border-2 p-3 text-xs transition-colors ${
                                  duplicateChoice === cand.incident_id
                                    ? 'border-[#0E1116] bg-[#FFF4B0]/50'
                                    : 'border-[#D9DFE7] bg-white hover:border-[#0E1116]'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name="duplicate-choice"
                                  checked={duplicateChoice === cand.incident_id}
                                  onChange={() => setDuplicateChoice(cand.incident_id)}
                                  className="mt-0.5 accent-[#0E1116]"
                                />
                                <div className="flex-1">
                                  <div className="flex flex-wrap items-center justify-between gap-1">
                                    <span className="font-mono font-bold text-[#0E1116]">
                                      {cand.tracking_code}
                                    </span>
                                    <span className="rounded-full border border-[#0E1116] bg-[#FFD60A] px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#0E1116]">
                                      {cand.distance_m}m away
                                    </span>
                                  </div>
                                  <p className="mt-1 text-[#566070]">
                                    Status: <strong className="text-[#0E1116]">{cand.status}</strong> ·{' '}
                                    {cand.reporter_count} unique reporters
                                    {cand.cosine_similarity !== null &&
                                      ` · Cosine ${Number(cand.cosine_similarity).toFixed(2)}`}
                                  </p>
                                </div>
                              </label>
                            ))}

                            <label
                              className={`flex cursor-pointer items-center gap-2.5 rounded-xl border-2 p-3 text-xs font-bold ${
                                duplicateChoice === null
                                  ? 'border-[#0E1116] bg-[#FFF4B0]/50 text-[#0E1116]'
                                  : 'border-[#D9DFE7] bg-white text-[#566070]'
                              }`}
                            >
                              <input
                                type="radio"
                                name="duplicate-choice"
                                checked={duplicateChoice === null}
                                onChange={() => setDuplicateChoice(null)}
                                className="accent-[#0E1116]"
                              />
                              <span>Report as a separate new incident</span>
                            </label>
                          </div>
                        ) : (
                          <p className="mt-2 text-xs text-[#566070]">
                            No active matching incidents found within 50m. A new tracking code will be
                            issued on submit.
                          </p>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {submitError && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-xl border-2 border-[#E5392F] bg-[#FEF2F2] p-3 text-xs font-bold text-[#7F1D1D]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{submitError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={!analysisDraft || submitting || isNonCivicIssue || isScreenReplayBlocked}
                className="cp-btn p mt-5 w-full"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-4 w-4" aria-hidden="true" />
                )}
                {submitting
                  ? 'Submitting Report...'
                  : isNonCivicIssue
                    ? 'Blocked — Not a Civic Issue'
                    : isScreenReplayBlocked
                      ? 'Blocked — Screen Replay Detected'
                      : duplicateChoice
                        ? 'Confirm & Link to Existing Incident'
                        : 'Submit New Issue Report'}
              </button>
            </div>
          </section>
        </div>
      </form>
    </CitizenDashboardLayout>
  )
}
