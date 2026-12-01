import { useCallback, useState } from 'react'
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

  const handleFileChange = useCallback((nextFile, nextMeta) => {
    setFile(nextFile)
    setCaptureMeta(nextMeta)
    // Changing image invalidates existing draft per PRD
    setAnalysisDraft(null)
    setDuplicateChoice(null)
    setSubmitError('')
    setSubmittedResult(null)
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
    if (!selectedCategory) {
      setSubmitError('Select an issue category.')
      return
    }

    setSubmitError('')
    setSubmitting(true)
    try {
      const res = await submitCitizenReport({
        draftId: analysisDraft.draft_id,
        category: selectedCategory,
        duplicateIncidentId: duplicateChoice,
        file,
        lat: location.lat,
        lng: location.lng,
        accuracy: location.accuracy,
        locationSource: location.source,
        description,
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
      <div className="mb-6 flex flex-col justify-between gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-civic-blue">
            Citizen Dashboard · Page 1
          </p>
          <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-navy-900 sm:text-3xl">
            Live Camera Report &amp; GPS Attendance
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Capture live photo evidence, verify your GPS attendance coordinates, check for 50m
            duplicates, and submit.
          </p>
        </div>

        <Link
          to="/my-issues"
          className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-navy-900 hover:bg-slate-50"
        >
          View Reported Issue Status
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {submittedResult && (
        <div
          role="status"
          className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-emerald-300 bg-emerald-50 p-5 text-emerald-950 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" aria-hidden="true" />
            <div>
              <p className="text-sm font-extrabold">
                {submittedResult.linked
                  ? 'Linked to Existing Nearby Incident'
                  : 'Civic Issue Report Submitted'}
              </p>
              <p className="mt-1 text-xs text-emerald-900">
                Tracking Code:{' '}
                <span className="rounded bg-white px-2 py-0.5 font-mono font-bold text-navy-900">
                  {submittedResult.tracking_code}
                </span>{' '}
                · Current Status: <strong>{submittedResult.status}</strong>
                {submittedResult.source === 'local-demo' && ' · Saved as DEMO RECORD'}
              </p>
            </div>
          </div>
          <Link
            to="/my-issues"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg bg-navy-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-navy-800"
          >
            Track Status on Page 2
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-12">
        {/* Left column: Live Camera + Live GPS Attendance */}
        <div className="space-y-6 lg:col-span-7">
          <LiveCameraUpload
            file={file}
            captureMeta={captureMeta}
            onChange={handleFileChange}
          />
          <LiveGpsAttendance
            location={location}
            onLocationChange={handleLocationChange}
          />
        </div>

        {/* Right column: Description, AI Analysis, Duplicate Dialog, Submit */}
        <div className="space-y-6 lg:col-span-5">
          <section
            aria-labelledby="details-submit-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:sticky lg:top-32"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-navy-900">
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Step 3 · Category, Duplicates &amp; Submit
            </span>
            <h2
              id="details-submit-heading"
              className="mt-2 font-display text-lg font-bold text-navy-900"
            >
              Classify &amp; Verify Nearby Issues
            </h2>

            <div className="mt-4">
              <div className="flex items-center justify-between">
                <label htmlFor="issue-description" className="text-xs font-bold text-navy-900">
                  Optional Description
                </label>
                <span className="font-mono text-[11px] text-slate-500">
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
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400"
              />
            </div>

            <button
              type="button"
              onClick={handleAnalyze}
              disabled={!file || !location || analyzing}
              className="mt-4 inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-navy-900 bg-white px-4 py-2.5 text-sm font-bold text-navy-900 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {analyzing ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Cpu className="h-4 w-4 text-civic-blue" aria-hidden="true" />
              )}
              {analyzing ? 'Analyzing Photo & 50m Radius...' : 'Analyze Photo & Check Duplicates'}
            </button>

            {(!file || !location) && (
              <p className="mt-2 text-center text-[11px] text-slate-500">
                Complete Step 1 (Photo) and Step 2 (GPS/Map Pin) to enable analysis.
              </p>
            )}

            {/* Analysis Results + Manual Category Confirmation */}
            {analysisDraft && (
              <div className="mt-5 space-y-4 border-t border-slate-200 pt-5">
                <div
                  role={isNonCivicIssue ? 'alert' : undefined}
                  className={`rounded-xl border p-3.5 text-xs ${
                    isNonCivicIssue
                      ? 'border-red-300 bg-red-50 text-red-950'
                      : analysisDraft.source === 'api' && analysisDraft.ai_available !== false
                        ? 'border-sky-200 bg-sky-50 text-sky-950'
                        : 'border-amber-200 bg-amber-50 text-amber-950'
                  }`}
                >
                  <p className="font-bold">
                    {isNonCivicIssue
                      ? 'Not a Civic Infrastructure Issue — Submission Blocked'
                      : analysisDraft.source === 'api' && analysisDraft.ai_available !== false
                        ? 'CLIP Category Suggestion'
                        : 'AI Unavailable — Manual Category Mode'}
                  </p>
                  <p className="mt-1 leading-relaxed">{analysisDraft.reason}</p>
                  {isNonCivicIssue && (
                    <p className="mt-2 font-semibold text-red-900">
                      Retake a live photo of an actual civic issue (pothole, garbage, waterlogging,
                      streetlight, road damage, or sewage) and re-analyze to unlock submission.
                    </p>
                  )}
                </div>

                {!isNonCivicIssue && (
                  <>
                    <div>
                      <label htmlFor="category-select" className="block text-xs font-bold text-navy-900">
                        Confirm Issue Category
                      </label>
                      <select
                        id="category-select"
                        value={selectedCategory}
                        onChange={(e) => setSelectedCategory(e.target.value)}
                        className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-navy-900"
                      >
                        {ALL_CATEGORIES.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1.5 text-[11px] text-slate-600">
                        Suggested rule-based severity:{' '}
                        <strong className="text-navy-900">
                          {suggestedSeverity}/5 ({SEVERITY_RUBRIC[suggestedSeverity]})
                        </strong>{' '}
                        — confirmed by ward officer.
                      </p>
                    </div>

                    {/* 50m Duplicate Candidates */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <div className="flex items-center gap-2 text-xs font-bold text-navy-900">
                        <CopyCheck className="h-4 w-4 text-civic-blue" aria-hidden="true" />
                        <span>
                          50m Duplicate Check ({analysisDraft.candidates?.length || 0} candidate
                          {analysisDraft.candidates?.length === 1 ? '' : 's'})
                        </span>
                      </div>

                      {analysisDraft.candidates?.length > 0 ? (
                        <div className="mt-3 space-y-2.5">
                          <p className="text-[11px] text-slate-600">
                            Confirm if your photo matches an active nearby incident, or keep as a separate
                            report:
                          </p>
                          {analysisDraft.candidates.map((cand) => (
                            <label
                              key={cand.incident_id}
                              className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-xs transition-colors ${
                                duplicateChoice === cand.incident_id
                                  ? 'border-navy-900 bg-white ring-1 ring-navy-900'
                                  : 'border-slate-200 bg-white hover:border-slate-300'
                              }`}
                            >
                              <input
                                type="radio"
                                name="duplicate-choice"
                                checked={duplicateChoice === cand.incident_id}
                                onChange={() => setDuplicateChoice(cand.incident_id)}
                                className="mt-0.5 accent-navy-900"
                              />
                              <div className="flex-1">
                                <div className="flex flex-wrap items-center justify-between gap-1">
                                  <span className="font-mono font-bold text-navy-900">
                                    {cand.tracking_code}
                                  </span>
                                  <span className="rounded bg-amber-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-amber-900">
                                    {cand.distance_m}m away
                                  </span>
                                </div>
                                <p className="mt-1 text-slate-600">
                                  Status: <strong>{cand.status}</strong> · {cand.reporter_count} unique
                                  reporters
                                  {cand.cosine_similarity !== null &&
                                    ` · Cosine ${Number(cand.cosine_similarity).toFixed(2)}`}
                                </p>
                              </div>
                            </label>
                          ))}

                          <label
                            className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-3 text-xs font-semibold ${
                              duplicateChoice === null
                                ? 'border-navy-900 bg-white ring-1 ring-navy-900'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <input
                              type="radio"
                              name="duplicate-choice"
                              checked={duplicateChoice === null}
                              onChange={() => setDuplicateChoice(null)}
                              className="accent-navy-900"
                            />
                            <span>Report as a separate new incident</span>
                          </label>
                        </div>
                      ) : (
                        <p className="mt-2 text-xs text-slate-600">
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
                className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-900"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={!analysisDraft || submitting || isNonCivicIssue}
              className="mt-5 inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-navy-900 px-5 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-50"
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
                  : duplicateChoice
                    ? 'Confirm & Link to Existing Incident'
                    : 'Submit New Issue Report'}
            </button>
          </section>
        </div>
      </form>
    </CitizenDashboardLayout>
  )
}
