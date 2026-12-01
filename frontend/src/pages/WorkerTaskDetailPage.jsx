import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { MapContainer, Marker, Popup } from 'react-leaflet'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Loader2,
  MapPin,
  Play,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import { WorkerDashboardLayout } from '../components/WorkerDashboardLayout'
import { CivicTileLayer, MapViewportSync } from '../components/CivicMapLayers'
import { CIVIC_PIN_ICON } from '../features/mapIcons'
import { LiveCameraUpload } from '../components/LiveCameraUpload'
import { LiveGpsAttendance } from '../components/LiveGpsAttendance'
import { ResilientImage } from '../components/ResilientImage'
import { WardInfoSection } from '../components/WardInfoSection'
import { useCivicAuth } from '../auth/authContext'
import { ISSUE_CATEGORIES, SEVERITY_RUBRIC } from '../features/priority'
import { distanceMeters } from '../features/citizenStore'
import {
  analyzeWorkerProof,
  fetchWorkerTasks,
  startWorkerTask,
  submitWorkerProof,
} from '../features/workerStore'

const URGENCY_BADGE = {
  Critical: 'border-red-300 bg-red-50 text-red-900',
  High: 'border-amber-300 bg-amber-50 text-amber-900',
  Normal: 'border-emerald-200 bg-emerald-50 text-emerald-900',
}

function getCategoryLabel(categoryId) {
  return ISSUE_CATEGORIES.find((c) => c.id === categoryId)?.label || 'Other Civic Hazard'
}

export function WorkerTaskDetailPage() {
  const { id } = useParams()
  const { mode, getToken } = useCivicAuth()
  const isClerkMode = mode === 'clerk'

  const [task, setTask] = useState(null)
  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)

  // Live Camera & Live GPS state for Proof-of-Resolution (no file upload allowed)
  const [proofFile, setProofFile] = useState(null)
  const [captureMeta, setCaptureMeta] = useState(null)
  const [proofLocation, setProofLocation] = useState(null)
  const [proofNotes, setProofNotes] = useState('')
  const [analyzingProof, setAnalyzingProof] = useState(false)
  const [proofAnalysis, setProofAnalysis] = useState(null)
  const [submittingProof, setSubmittingProof] = useState(false)
  const [proofError, setProofError] = useState('')
  const [proofResult, setProofResult] = useState(null)

  const loadTask = useCallback(async () => {
    const res = await fetchWorkerTasks({ getToken, isClerkMode })
    const found = res.items.find((item) => item.id === id) || null
    setTask(found)
    setLoading(false)
  }, [getToken, isClerkMode, id])

  useEffect(() => {
    let active = true
    fetchWorkerTasks({ getToken, isClerkMode }).then((res) => {
      if (!active) return
      setTask(res.items.find((item) => item.id === id) || null)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [getToken, isClerkMode, id])

  const handleStartWork = async () => {
    if (!task || starting) return
    setStarting(true)
    try {
      await startWorkerTask({ taskId: task.id, getToken, isClerkMode })
      await loadTask()
    } finally {
      setStarting(false)
    }
  }

  const runProofAiCheck = useCallback(
    async (fileToCheck, locToCheck = proofLocation, metaToCheck = captureMeta) => {
      if (!task || !fileToCheck) return
      setAnalyzingProof(true)
      try {
        const analysis = await analyzeWorkerProof({
          taskId: task.id,
          file: fileToCheck,
          lat: locToCheck?.lat,
          lng: locToCheck?.lng,
          motionChallenge: metaToCheck?.motionChallenge || null,
          getToken,
          isClerkMode,
        })
        setProofAnalysis(analysis)
      } finally {
        setAnalyzingProof(false)
      }
    },
    [task, proofLocation, captureMeta, getToken, isClerkMode]
  )

  const isProofAiPassed = Boolean(
    proofAnalysis?.ai_available &&
      proofAnalysis.motion_geometry_valid !== false &&
      proofAnalysis.same_place &&
      proofAnalysis.issue_resolved &&
      Number(proofAnalysis.confidence) >= 0.7 &&
      (proofAnalysis.gps_distance_m === null || proofAnalysis.gps_distance_m <= 50)
  )

  const isProofAiBlocked = Boolean(
    captureMeta?.livenessCheck?.suspicionLevel === 'high' ||
      (proofAnalysis?.ai_available && !isProofAiPassed) ||
      proofAnalysis?.source === 'local-degraded'
  )

  const proofBlockDetail = (() => {
    if (!isProofAiBlocked) return ''
    if (captureMeta?.livenessCheck?.suspicionLevel === 'high') {
      return 'Screen Reflection Detected'
    }
    if (proofAnalysis?.source === 'local-degraded') {
      return proofAnalysis.reason || 'AI Verification Service Error'
    }
    const mt = proofAnalysis?.mismatch_type
    const gpsOut =
      proofAnalysis?.gps_distance_m !== null &&
      proofAnalysis?.gps_distance_m !== undefined &&
      proofAnalysis.gps_distance_m > 50
    if (proofAnalysis?.motion_geometry_valid === false || mt === 'scene_liveness') {
      return '3D Scene / Movement Spoof Detected'
    }
    if (mt === 'photo_and_location' || (!proofAnalysis?.same_place && gpsOut)) {
      return 'Photo & GPS Location Mismatch'
    }
    if (mt === 'photo' || !proofAnalysis?.same_place) {
      return 'Photo Mismatch (Wrong Location / Unrelated Scene)'
    }
    if (mt === 'location' || gpsOut) {
      return `GPS Location Mismatch (${proofAnalysis.gps_distance_m}m > 50m)`
    }
    if (mt === 'not_resolved' || !proofAnalysis?.issue_resolved) {
      return 'Issue Not Resolved Yet'
    }
    if (mt === 'low_confidence' || Number(proofAnalysis?.confidence) < 0.7) {
      return `Low AI Confidence (${Math.round(Number(proofAnalysis?.confidence || 0) * 100)}%)`
    }
    return 'AI Verification Error'
  })()

  const handleSubmitProof = async (event) => {
    event.preventDefault()
    if (!task || submittingProof || analyzingProof) return

    if (!proofFile) {
      setProofError('Capture a live after-resolution photo using the camera first.')
      return
    }
    if (isProofAiBlocked) {
      setProofError(
        captureMeta?.livenessCheck?.suspicionLevel === 'high'
          ? 'Flash screen-reflection spoof detected during live capture. Retake a genuine outdoor live photo.'
          : proofAnalysis?.reason ||
              'AI detected a mismatch, unresolved hazard, or verification error. Retake a valid on-site photo and re-check with AI to unlock submission.'
      )
      return
    }
    if (!proofLocation) {
      setProofError('Capture your live GPS attendance at the work site before submitting proof.')
      return
    }

    setProofError('')
    setSubmittingProof(true)
    try {
      const result = await submitWorkerProof({
        taskId: task.id,
        draftId: proofAnalysis?.draft_id || null,
        draftToken: proofAnalysis?.draft_token || null,
        file: proofFile,
        lat: proofLocation.lat,
        lng: proofLocation.lng,
        accuracy: proofLocation.accuracy,
        locationSource: proofLocation.source,
        notes: proofNotes,
        getToken,
        isClerkMode,
      })
      setProofResult(result)
      setProofFile(null)
      setCaptureMeta(null)
      setProofAnalysis(null)
      setProofNotes('')
      setTask((current) => current ? {
        ...current,
        status: result.status,
        evidence: {
          verdict: result.verdict,
          reason: result.reason,
          detected_scene: result.detected_scene,
          same_place: result.same_place,
          issue_resolved: result.issue_resolved,
          confidence: result.confidence,
          mismatchType: result.mismatchType,
          after_image_url: result.after_image_url,
          after_image_fallback_url: result.after_image_fallback_url || null,
          distance_from_incident_m: result.distance_from_incident_m,
        },
      } : current)
    } catch (err) {
      setProofError(err?.message || 'Failed to upload proof. Please retry.')
    } finally {
      setSubmittingProof(false)
    }
  }

  const liveDistanceFromIncident =
    task && proofLocation
      ? distanceMeters(task.lat, task.lng, proofLocation.lat, proofLocation.lng)
      : null

  return (
    <WorkerDashboardLayout showBackToQueue>
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          Loading assigned issue details...
        </div>
      ) : !task ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <p className="font-display text-lg font-bold text-navy-900">Assigned task not found</p>
          <p className="mt-1 text-xs text-slate-600">
            Workers can only access incidents directly assigned to their account.
          </p>
          <Link
            to="/worker"
            className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-xs font-bold text-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Assigned Tasks
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Header Banner */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6 lg:flex-row lg:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-extrabold text-civic-blue">
                  {task.tracking_code}
                </span>
                {task.is_demo && (
                  <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                    DEMO RECORD
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                    URGENCY_BADGE[task.priority?.tier] || URGENCY_BADGE.Normal
                  }`}
                >
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  {task.priority?.tier} Urgency ({task.priority?.total}/100)
                </span>
                <span className="rounded-full border border-slate-300 bg-slate-100 px-3 py-0.5 text-xs font-bold text-navy-900">
                  Status: {task.status}
                </span>
              </div>

              <h1 className="mt-2 font-display text-2xl font-extrabold text-navy-900">
                {getCategoryLabel(task.category)}
              </h1>
              <p className="mt-1 max-w-3xl text-sm text-slate-700">{task.description}</p>
            </div>

            {task.status === 'Assigned' && (
              <button
                type="button"
                onClick={handleStartWork}
                disabled={starting}
                className="inline-flex min-h-[48px] w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-navy-900 px-6 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-navy-800 disabled:opacity-60 lg:w-auto"
              >
                {starting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="h-4 w-4" aria-hidden="true" />
                )}
                {starting ? 'Starting Work...' : 'Start Work on Site'}
              </button>
            )}
          </div>

          {/* Issue Location Map & Urgency Breakdown */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Incident Location Map */}
            <section
              aria-labelledby="issue-location-heading"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2
                    id="issue-location-heading"
                    className="flex items-center gap-2 font-display text-lg font-bold text-navy-900"
                  >
                    <MapPin className="h-5 w-5 text-civic-blue" aria-hidden="true" />
                    Reported Issue Location
                  </h2>
                  <p className="mt-0.5 font-mono text-xs text-slate-600">
                    {Number(task.lat).toFixed(6)}, {Number(task.lng).toFixed(6)} · Source:{' '}
                    {task.location_source?.toUpperCase()}
                    {task.gps_accuracy ? ` (±${task.gps_accuracy}m)` : ''}
                  </p>
                </div>

                <a
                  href={`https://www.openstreetmap.org/?mlat=${task.lat}&mlon=${task.lng}#map=17/${task.lat}/${task.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-navy-900 hover:bg-slate-50 sm:min-h-[38px] sm:w-auto"
                >
                  Open Directions
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>

              <div className="mt-4 h-56 overflow-hidden rounded-xl border border-slate-200 sm:h-64">
                <MapContainer
                  center={[task.lat, task.lng]}
                  zoom={16}
                  className="h-full w-full"
                  scrollWheelZoom={false}
                  style={{ backgroundColor: '#e2e8f0' }}
                >
                  <CivicTileLayer />
                  <MapViewportSync lat={task.lat} lng={task.lng} />
                  <Marker icon={CIVIC_PIN_ICON} position={[task.lat, task.lng]}>
                    <Popup>
                      <strong>{task.tracking_code}</strong>
                      <br />
                      {getCategoryLabel(task.category)}
                    </Popup>
                  </Marker>
                </MapContainer>
              </div>
            </section>

            {/* Urgency Breakdown Card */}
            <section
              aria-labelledby="urgency-heading"
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5"
            >
              <div>
                <h2
                  id="urgency-heading"
                  className="flex items-center gap-2 font-display text-lg font-bold text-navy-900"
                >
                  <ShieldAlert className="h-5 w-5 text-amber-600" aria-hidden="true" />
                  Urgency &amp; Triage Breakdown
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Assigned by <strong>{task.assigned_by}</strong> · {task.department}
                </p>

                <dl className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <dt className="font-semibold text-slate-700">Severity (40% weight)</dt>
                    <dd className="font-mono font-bold text-navy-900">
                      {task.severity}/5 ({SEVERITY_RUBRIC[task.severity]}) →{' '}
                      {task.priority?.severityPoints} pts
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="font-semibold text-slate-700">Unique Reporters (30%)</dt>
                    <dd className="font-mono font-bold text-navy-900">
                      {task.reporter_count} citizens → {task.priority?.reporterPoints} pts
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="font-semibold text-slate-700">Waiting Days (30%)</dt>
                    <dd className="font-mono font-bold text-navy-900">
                      {task.waiting_days} days → {task.priority?.agingPoints} pts
                    </dd>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-200 pt-2.5 text-sm">
                    <dt className="font-bold text-navy-900">Total Priority Score</dt>
                    <dd className="font-mono font-extrabold text-navy-900">
                      {task.priority?.total} / 100 ({task.priority?.tier})
                    </dd>
                  </div>
                </dl>

                {(task.ward_name_or_number || task.ward_incharge) && (
                  <WardInfoSection
                    wardNameOrNumber={task.ward_name_or_number}
                    wardIncharge={task.ward_incharge}
                  />
                )}

                {task.override_reason && (
                  <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-950">
                    <strong className="font-bold">Immediate Hazard Override:</strong>{' '}
                    {task.override_reason}
                  </div>
                )}

                {task.evidence && (
                  <div
                    className={`mt-4 rounded-xl border p-3.5 text-xs ${
                      task.evidence.review_state === 'returned'
                        ? 'border-amber-300 bg-amber-50 text-amber-950'
                        : 'border-sky-200 bg-sky-50 text-sky-950'
                    }`}
                  >
                    <p className="font-bold">
                      Latest Evidence Verdict: {task.evidence.verdict}
                    </p>
                    <p className="mt-1 leading-relaxed">{task.evidence.reason}</p>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Proof Submission Result Banner */}
          {proofResult && (
            <div
              role="status"
              className={`rounded-2xl border p-5 ${
                proofResult.status === 'Resolved'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                  : proofResult.status === 'Reopened'
                    ? 'border-red-300 bg-red-50 text-red-950'
                    : 'border-amber-300 bg-amber-50 text-amber-950'
              }`}
            >
              <div className="flex items-start gap-3">
                {proofResult.status === 'Reopened' ? (
                  <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-red-700" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" aria-hidden="true" />
                )}
                <div>
                  <p className="text-sm font-extrabold">
                    Proof-of-Resolution Submitted — Status: {proofResult.status}
                  </p>
                  {proofResult.detected_scene && (
                    <p className="mt-1 text-xs font-semibold">
                      AI Recognized: {proofResult.detected_scene}
                    </p>
                  )}
                  <p className="mt-1 text-xs leading-relaxed">
                    AI Verdict: <strong>{proofResult.verdict}</strong> · Distance from
                    incident pin: <strong>{proofResult.distance_from_incident_m}m</strong>.{' '}
                    {proofResult.reason}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Proof-of-Resolution Section (Live Camera ONLY + Live GPS Attendance) */}
          {task.status === 'Assigned' ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
              <p className="font-display text-base font-bold text-navy-900">
                Start work on site to unlock Proof-of-Resolution
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Click <strong>Start Work on Site</strong> above once you arrive at the issue
                location. After resolving, capture live camera + live GPS proof here (no file upload
                permitted).
              </p>
            </div>
          ) : task.status === 'In Progress' ? (
            <form onSubmit={handleSubmitProof} className="space-y-6">
              <div className="rounded-2xl border border-navy-900/15 bg-navy-900 p-5 text-white">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                      After-Resolution Proof (No File Upload Allowed)
                    </p>
                    <h2 className="mt-1 font-display text-xl font-bold">
                      Capture Live After-Photo &amp; Live On-Site GPS
                    </h2>
                  </div>
                  {liveDistanceFromIncident !== null && (
                    <span
                      className={`rounded-full border px-3 py-1 font-mono text-xs font-bold ${
                        liveDistanceFromIncident <= 50
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                          : 'border-amber-300 bg-amber-50 text-amber-950'
                      }`}
                    >
                      {liveDistanceFromIncident}m from incident pin (
                      {liveDistanceFromIncident <= 50 ? '≤ 50m OK' : '> 50m Warning'})
                    </span>
                  )}
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                <div className="space-y-6 lg:col-span-7">
                  <LiveCameraUpload
                    file={proofFile}
                    captureMeta={captureMeta}
                    onChange={(nextFile, nextMeta) => {
                      setProofFile(nextFile)
                      setCaptureMeta(nextMeta)
                      setProofAnalysis(null)
                      setProofError('')
                      if (nextFile) {
                        void runProofAiCheck(nextFile, proofLocation, nextMeta)
                      }
                    }}
                  />
                  <LiveGpsAttendance
                    location={proofLocation}
                    onLocationChange={(loc) => {
                      setProofLocation(loc)
                      setProofError('')
                    }}
                  />
                </div>

                <div className="lg:col-span-5">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:sticky lg:top-24">
                    <h3 className="font-display text-lg font-bold text-navy-900">
                      Submit Resolution Proof
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">
                      After-photo must be captured live via camera and verified against the incident
                      pin (≤ 50m). Ward officer approval is always required before final closure.
                    </p>

                    <div className="mt-4 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-700">Live Camera Photo</span>
                        <span
                          className={`font-bold ${
                            proofFile ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {proofFile ? 'Captured Ready' : 'Required'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-700">On-Site GPS Attendance</span>
                        <span
                          className={`font-bold ${
                            proofLocation ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {proofLocation
                            ? `${proofLocation.source.toUpperCase()} (${liveDistanceFromIncident}m away)`
                            : 'Required'}
                        </span>
                      </div>
                    </div>

                    {proofFile && (
                      <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-bold text-navy-900">
                            <Cpu className="h-4 w-4 text-civic-blue" aria-hidden="true" />
                            AI Before/After &amp; Depth Check
                          </span>
                          <button
                            type="button"
                            disabled={analyzingProof}
                            onClick={() =>
                              void runProofAiCheck(proofFile, proofLocation, captureMeta)
                            }
                            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-navy-900 hover:bg-slate-100 disabled:opacity-50 sm:min-h-[32px] sm:px-2.5 sm:py-1"
                          >
                            {analyzingProof ? 'Checking...' : 'Re-Check with AI'}
                          </button>
                        </div>

                        {analyzingProof ? (
                          <div className="flex items-center gap-2 text-slate-600">
                            <Loader2 className="h-4 w-4 animate-spin text-civic-blue" aria-hidden="true" />
                            <span>Recognizing photo &amp; checking before/after scene match...</span>
                          </div>
                        ) : proofAnalysis?.ai_available ? (
                          <div
                            role={!isProofAiPassed ? 'alert' : undefined}
                            className={`rounded-lg border p-3 ${
                              isProofAiPassed
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                                : 'border-red-300 bg-red-50 text-red-950'
                            }`}
                          >
                            <p className="font-extrabold">
                              {proofAnalysis.motion_geometry_valid === false
                                ? 'AI Result: 3D Scene / Movement Spoof Detected — Submission Blocked'
                                : isProofAiPassed
                                  ? 'AI Result: Really Done — Ready to Mark Resolved'
                                  : 'AI Result: Error or Mismatch Detected — Submission Blocked'}
                            </p>
                            {proofAnalysis.detected_scene && (
                              <p className="mt-1">
                                <strong>AI Recognizes:</strong> {proofAnalysis.detected_scene}
                              </p>
                            )}
                            {proofAnalysis.motion_geometry_reason && (
                              <p className="mt-1">
                                <strong>3D Sequence Check:</strong>{' '}
                                {proofAnalysis.motion_geometry_reason}
                              </p>
                            )}
                            <p className="mt-1 font-mono text-[11px]">
                              Same Place: {proofAnalysis.same_place ? 'Yes' : 'No'} · Issue Done:{' '}
                              {proofAnalysis.issue_resolved ? 'Yes' : 'No'} · Confidence:{' '}
                              {Math.round(Number(proofAnalysis.confidence || 0) * 100)}%
                            </p>
                            <p className="mt-1 leading-relaxed">{proofAnalysis.reason}</p>
                            {!isProofAiPassed && (
                              <p className="mt-2 font-bold text-red-900">
                                Submission is blocked. Capture a valid after-resolution photo at the
                                issue site and re-check with AI.
                              </p>
                            )}
                          </div>
                        ) : proofAnalysis?.source === 'local-degraded' ? (
                          <div
                            role="alert"
                            className="rounded-lg border border-red-300 bg-red-50 p-3 text-red-950"
                          >
                            <p className="font-extrabold">
                              AI Verification Error — Submission Blocked
                            </p>
                            <p className="mt-1 leading-relaxed">{proofAnalysis.reason}</p>
                          </div>
                        ) : proofAnalysis ? (
                          <p className="text-slate-600">{proofAnalysis.reason}</p>
                        ) : null}
                      </div>
                    )}

                    <div className="mt-4">
                      <label htmlFor="worker-notes" className="block text-xs font-bold text-navy-900">
                        Optional Resolution Notes
                      </label>
                      <textarea
                        id="worker-notes"
                        rows={3}
                        maxLength={500}
                        value={proofNotes}
                        onChange={(e) => setProofNotes(e.target.value)}
                        placeholder="Describe repair completed on site..."
                        className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950"
                      />
                    </div>

                    {proofError && (
                      <div
                        role="alert"
                        className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-900"
                      >
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{proofError}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submittingProof || analyzingProof || isProofAiBlocked}
                      className="mt-5 inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-navy-900 px-5 py-3 text-center text-sm font-bold text-white shadow-xs transition-colors hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {submittingProof || analyzingProof ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                      ) : (
                        <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {submittingProof
                          ? 'Submitting Proof...'
                          : analyzingProof
                            ? 'Checking AI Verification...'
                            : isProofAiBlocked
                              ? `Submission Blocked — ${proofBlockDetail}`
                              : 'Submit Live Proof-of-Resolution'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </form>
          ) : (
            <section
              className={`rounded-2xl border bg-white p-6 shadow-xs ${
                task.status === 'Reopened'
                  ? 'border-red-300'
                  : task.status === 'Resolved'
                    ? 'border-emerald-300'
                    : 'border-amber-300'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-display text-lg font-bold text-navy-900">
                  {task.status === 'Reopened' ? (
                    <AlertTriangle className="h-5 w-5 text-red-700" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                  )}
                  {task.status === 'Resolved'
                    ? 'Issue Resolved — AI Verified Before & After'
                    : task.status === 'Reopened'
                      ? 'Reopened in Admin Page — Proof / Location Mismatch'
                      : `Submitted Proof-of-Resolution (${task.status})`}
                </h2>
                {task.evidence?.verdict && (
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-bold ${
                      task.status === 'Resolved'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                        : task.status === 'Reopened'
                          ? 'border-red-300 bg-red-50 text-red-900'
                          : 'border-amber-300 bg-amber-50 text-amber-950'
                    }`}
                  >
                    AI Verdict: {task.evidence.verdict}
                  </span>
                )}
              </div>

              {task.evidence && (
                <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                  {typeof task.evidence.same_place === 'boolean' && (
                    <span
                      className={`rounded-md border px-2.5 py-1 ${
                        task.evidence.same_place
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                          : 'border-red-200 bg-red-50 text-red-900'
                      }`}
                    >
                      Location Visual Match: {task.evidence.same_place ? 'Same Site' : 'Mismatch'}
                    </span>
                  )}
                  {typeof task.evidence.issue_resolved === 'boolean' && (
                    <span
                      className={`rounded-md border px-2.5 py-1 ${
                        task.evidence.issue_resolved
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                          : 'border-red-200 bg-red-50 text-red-900'
                      }`}
                    >
                      Issue State: {task.evidence.issue_resolved ? 'Resolved' : 'Not Resolved'}
                    </span>
                  )}
                  {task.evidence.distance_from_incident_m !== null &&
                    task.evidence.distance_from_incident_m !== undefined && (
                      <span
                        className={`rounded-md border px-2.5 py-1 font-mono ${
                          task.evidence.distance_from_incident_m <= 50
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                            : 'border-red-200 bg-red-50 text-red-900'
                        }`}
                      >
                        GPS Distance: {task.evidence.distance_from_incident_m}m (
                        {task.evidence.distance_from_incident_m <= 50 ? '≤ 50m OK' : '> 50m Mismatch'})
                      </span>
                    )}
                </div>
              )}

              {(task.before_image_url ||
                task.before_image_fallback_url ||
                task.evidence?.after_image_url ||
                task.evidence?.after_image_fallback_url) && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {(task.before_image_url || task.before_image_fallback_url) && (
                    <div>
                      <p className="mb-1.5 font-mono text-[11px] font-bold uppercase text-slate-600">
                        Before Photo (Citizen Report)
                      </p>
                      <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                        <ResilientImage
                          src={task.before_image_url}
                          fallbackSrc={task.before_image_fallback_url}
                          alt={`Before photo for ${task.tracking_code}`}
                          className="h-60 w-full object-contain"
                        />
                      </div>
                    </div>
                  )}
                  {(task.evidence?.after_image_url || task.evidence?.after_image_fallback_url) && (
                    <div>
                      <p className="mb-1.5 font-mono text-[11px] font-bold uppercase text-slate-600">
                        After Photo (Worker Proof)
                      </p>
                      <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                        <ResilientImage
                          src={task.evidence.after_image_url}
                          fallbackSrc={task.evidence.after_image_fallback_url}
                          alt={`After-resolution proof for ${task.tracking_code}`}
                          className="h-60 w-full object-contain"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
              <p className="mt-3 text-xs leading-relaxed text-slate-700">{task.evidence?.reason}</p>
            </section>
          )}
        </div>
      )}
    </WorkerDashboardLayout>
  )
}
