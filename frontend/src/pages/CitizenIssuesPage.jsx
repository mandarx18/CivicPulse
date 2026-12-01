import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowUp,
  Camera,
  CheckCircle2,
  Clock,
  MapPin,
  MessageSquare,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { CitizenDashboardLayout } from '../components/CitizenDashboardLayout'
import { AccountabilityShareSection } from '../components/AccountabilityShareSection'
import { WardInfoSection } from '../components/WardInfoSection'
import { useCivicAuth } from '../auth/authContext'
import { ISSUE_CATEGORIES, STATE_MACHINE_STEPS } from '../features/priority'
import {
  fetchCitizenIncidents,
  submitCitizenFeedback,
} from '../features/citizenStore'

const STATUS_BADGE = {
  Reported: 'border-slate-300 bg-slate-100 text-slate-800',
  Assigned: 'border-sky-200 bg-sky-50 text-sky-900',
  'In Progress': 'border-amber-300 bg-amber-50 text-amber-900',
  'Verification Pending': 'border-amber-400 bg-amber-100 text-amber-950',
  Resolved: 'border-emerald-300 bg-emerald-50 text-emerald-900',
}

function getCategoryLabel(categoryId) {
  return ISSUE_CATEGORIES.find((c) => c.id === categoryId)?.label || 'Other Civic Hazard'
}

function formatTimestamp(iso) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

export function CitizenIssuesPage() {
  const { id: routeIssueId } = useParams()
  const { mode, getToken } = useCivicAuth()
  const isClerkMode = mode === 'clerk'

  const [incidents, setIncidents] = useState([])
  const [dataSource, setDataSource] = useState('local-demo')
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedId, setSelectedId] = useState(routeIssueId || null)

  const [feedbackComment, setFeedbackComment] = useState('')
  const [feedbackSaving, setFeedbackSaving] = useState(false)
  const listTopRef = useRef(null)
  const detailRef = useRef(null)

  const handleSelectIssue = (issueId) => {
    setSelectedId(issueId)
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      requestAnimationFrame(() => {
        detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    }
  }

  const applyLoadedIncidents = useCallback(
    (res) => {
      setIncidents(res.items)
      setDataSource(res.source)
      setSelectedId((prev) => {
        const routeMatch = routeIssueId
          ? res.items.find((i) => i.id === routeIssueId || i.incident_id === routeIssueId)
          : null
        if (routeMatch) return routeMatch.id
        if (prev && res.items.some((i) => i.id === prev)) return prev
        return res.items[0]?.id || null
      })
      setLoading(false)
    },
    [routeIssueId]
  )

  const reloadIssues = useCallback(async () => {
    const res = await fetchCitizenIncidents({ getToken, isClerkMode })
    applyLoadedIncidents(res)
  }, [getToken, isClerkMode, applyLoadedIncidents])

  useEffect(() => {
    let active = true
    const load = () => {
      fetchCitizenIncidents({ getToken, isClerkMode }).then((res) => {
        if (active) applyLoadedIncidents(res)
      })
    }
    load()

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') load()
    }
    window.addEventListener('storage', load)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      active = false
      window.removeEventListener('storage', load)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [getToken, isClerkMode, applyLoadedIncidents])

  const filteredIncidents = useMemo(() => {
    return incidents.filter((item) => {
      const matchesStatus = statusFilter === 'All' || item.status === statusFilter
      const q = searchQuery.trim().toLowerCase()
      const matchesSearch =
        !q ||
        item.tracking_code?.toLowerCase().includes(q) ||
        getCategoryLabel(item.category).toLowerCase().includes(q) ||
        item.description?.toLowerCase().includes(q)
      return matchesStatus && matchesSearch
    })
  }, [incidents, statusFilter, searchQuery])

  const selectedIncident = useMemo(
    () =>
      filteredIncidents.find((item) => item.id === selectedId) ||
      incidents.find((item) => item.id === selectedId) ||
      filteredIncidents[0] ||
      null,
    [filteredIncidents, incidents, selectedId]
  )

  // Live KPI counts computed strictly from loaded records (never hardcoded)
  const kpis = useMemo(() => {
    const total = incidents.length
    const active = incidents.filter((i) => i.status !== 'Resolved').length
    const pendingVerify = incidents.filter((i) => i.status === 'Verification Pending').length
    const resolved = incidents.filter((i) => i.status === 'Resolved').length
    return { total, active, pendingVerify, resolved }
  }, [incidents])

  const handleFeedback = async (fixed) => {
    if (!selectedIncident || feedbackSaving) return
    setFeedbackSaving(true)
    try {
      await submitCitizenFeedback({
        incidentId: selectedIncident.id,
        fixed,
        comment: feedbackComment,
        getToken,
        isClerkMode,
      })
      setFeedbackComment('')
      await reloadIssues()
    } finally {
      setFeedbackSaving(false)
    }
  }

  return (
    <CitizenDashboardLayout issueCountOverride={incidents.length}>
      <div className="mb-6 flex flex-col justify-between gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-civic-blue">
            Citizen Dashboard · Page 2
          </p>
          <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-navy-900 sm:text-3xl">
            Reported Issue Status &amp; Timeline
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track live workflow states, unique grouped reporter counts, resolution evidence, and
            post-closure verification.
          </p>
        </div>

        <Link
          to="/report"
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-xs font-bold text-white hover:bg-navy-800"
        >
          <Camera className="h-4 w-4" aria-hidden="true" />
          New Live Camera Report
        </Link>
      </div>

      {/* Computed KPI Strip */}
      <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <dt className="text-xs font-semibold text-slate-500">Tracked Issues</dt>
          <dd className="mt-1 font-mono text-2xl font-extrabold text-navy-900">{kpis.total}</dd>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <dt className="text-xs font-semibold text-slate-500">Active in Queue</dt>
          <dd className="mt-1 font-mono text-2xl font-extrabold text-civic-blue">{kpis.active}</dd>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <dt className="text-xs font-semibold text-amber-900">Verification Pending</dt>
          <dd className="mt-1 font-mono text-2xl font-extrabold text-amber-800">
            {kpis.pendingVerify}
          </dd>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
          <dt className="text-xs font-semibold text-emerald-900">Resolved</dt>
          <dd className="mt-1 font-mono text-2xl font-extrabold text-emerald-800">
            {kpis.resolved}
          </dd>
        </div>
      </dl>

      {/* Filters & Search */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
          role="group"
          aria-label="Filter issues by status"
        >
          {['All', ...STATE_MACHINE_STEPS].map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={statusFilter === status}
              onClick={() => setStatusFilter(status)}
              className={`min-h-[40px] shrink-0 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                statusFilter === status
                  ? 'border-navy-900 bg-navy-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <label htmlFor="issue-search" className="sr-only">
            Search by tracking code or category
          </label>
          <input
            id="issue-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search CP-DEMO or category..."
            className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400"
          />
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          Loading reported issues...
        </div>
      ) : filteredIncidents.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <p className="font-display text-base font-bold text-navy-900">
            No matching reported issues found
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Adjust your filter or submit a new live camera report on Page 1.
          </p>
          <Link
            to="/report"
            className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-xs font-bold text-white"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            Report an Issue
          </Link>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left list: Issue Status Cards */}
          <div ref={listTopRef} className="scroll-mt-32 space-y-3 lg:col-span-5">
            {filteredIncidents.map((item) => {
              const isSelected = selectedIncident?.id === item.id
              const stepIdx = Math.max(0, STATE_MACHINE_STEPS.indexOf(item.status))
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectIssue(item.id)}
                  className={`w-full cursor-pointer rounded-2xl border p-4 text-left transition-all ${
                    isSelected
                      ? 'border-navy-900 bg-white shadow-sm ring-1 ring-navy-900'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-navy-900">
                        {item.tracking_code}
                      </span>
                      {item.is_demo && (
                        <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                          DEMO RECORD
                        </span>
                      )}
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                        STATUS_BADGE[item.status] || STATUS_BADGE.Reported
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>

                  <h2 className="mt-2 font-display text-base font-bold text-navy-900">
                    {getCategoryLabel(item.category)}
                  </h2>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">{item.description}</p>

                  {/* 5-step status progress bar */}
                  <div className="mt-3 grid grid-cols-5 gap-1" aria-hidden="true">
                    {STATE_MACHINE_STEPS.map((st, idx) => (
                      <div
                        key={st}
                        className={`h-1.5 rounded-full ${
                          idx <= stepIdx
                            ? item.status === 'Resolved'
                              ? 'bg-emerald-600'
                              : 'bg-navy-900'
                            : 'bg-slate-200'
                        }`}
                      />
                    ))}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                      <Users className="h-3.5 w-3.5 text-civic-blue" aria-hidden="true" />
                      {item.reporter_count} unique reporter{item.reporter_count === 1 ? '' : 's'}
                    </span>
                    <div className="flex items-center gap-2">
                      {(item.evidence?.after_image_url || item.evidence?.afterPhotoUrl) && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          Proof Photo
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Updated {formatTimestamp(item.updated_at)}
                      </span>
                    </div>
                  </div>
                  {(item.ward_name_or_number || item.ward_incharge) && (
                    <p className="mt-2 truncate rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                      Ward: <strong className="text-navy-900">{item.ward_name_or_number}</strong>
                      {item.ward_incharge ? ` · In-charge: ${item.ward_incharge}` : ''}
                    </p>
                  )}
                </button>
              )
            })}
          </div>

          {/* Right detail: Timeline, GPS Attendance Record, Evidence & Feedback */}
          {selectedIncident && (
            <section
              ref={detailRef}
              aria-labelledby="detail-heading"
              className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6 lg:col-span-7"
            >
              <div className="mb-3 flex justify-end lg:hidden">
                <button
                  type="button"
                  onClick={() =>
                    listTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-navy-900"
                >
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  Back to Issue List
                </button>
              </div>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-extrabold text-civic-blue">
                      {selectedIncident.tracking_code}
                    </span>
                    {selectedIncident.is_demo && (
                      <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                        DEMO RECORD ({dataSource})
                      </span>
                    )}
                  </div>
                  <h2
                    id="detail-heading"
                    className="mt-1 font-display text-xl font-extrabold text-navy-900"
                  >
                    {getCategoryLabel(selectedIncident.category)}
                  </h2>
                </div>

                <span
                  className={`rounded-full border px-3 py-1 text-xs font-bold ${
                    STATUS_BADGE[selectedIncident.status] || STATUS_BADGE.Reported
                  }`}
                >
                  {selectedIncident.status}
                </span>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-slate-700">
                {selectedIncident.description}
              </p>

              {/* Metadata Grid */}
              <div className="mt-5 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    GPS Attendance
                  </p>
                  <p className="mt-1 flex items-center gap-1 font-mono text-xs font-semibold text-navy-900">
                    <MapPin className="h-3.5 w-3.5 text-civic-blue" aria-hidden="true" />
                    {Number(selectedIncident.lat).toFixed(4)},{' '}
                    {Number(selectedIncident.lng).toFixed(4)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Source: {selectedIncident.location_source?.toUpperCase()}{' '}
                    {selectedIncident.gps_accuracy ? `(±${selectedIncident.gps_accuracy}m)` : ''}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Grouped Reporters
                  </p>
                  <p className="mt-1 text-sm font-bold text-navy-900">
                    {selectedIncident.reporter_count} unique citizen
                    {selectedIncident.reporter_count === 1 ? '' : 's'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Severity: {selectedIncident.severity}/5
                  </p>
                </div>

                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Assigned Department
                  </p>
                  <p className="mt-1 text-xs font-bold text-navy-900">
                    {selectedIncident.department || 'Pending Ward Triage'}
                  </p>
                </div>
              </div>

              <WardInfoSection
                wardNameOrNumber={selectedIncident.ward_name_or_number}
                wardIncharge={selectedIncident.ward_incharge}
                wardInchargePhotoUrl={selectedIncident.ward_incharge_photo_url}
              />

              <AccountabilityShareSection
                key={selectedIncident.id}
                incident={selectedIncident}
                getToken={getToken}
                isClerkMode={isClerkMode}
              />

              {selectedIncident.image_preview_url && (
                <div className="mt-5">
                  <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Reported Issue Photo (Before)
                  </p>
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                    <img
                      src={selectedIncident.image_preview_url}
                      alt={`Submitted evidence for ${selectedIncident.tracking_code}`}
                      className="max-h-60 w-full object-contain"
                    />
                  </div>
                </div>
              )}

              {/* Proof-of-Resolution Evidence Box */}
              {selectedIncident.evidence && (() => {
                const proofPhotoUrl =
                  selectedIncident.evidence.after_image_url ||
                  selectedIncident.evidence.afterPhotoUrl
                const verdictText = selectedIncident.evidence.verdict
                  ? `${selectedIncident.evidence.verdict[0].toUpperCase()}${selectedIncident.evidence.verdict.slice(1)}`
                  : 'Pending'
                const hasDistance =
                  selectedIncident.evidence.distance_from_incident_m !== null &&
                  selectedIncident.evidence.distance_from_incident_m !== undefined

                return (
                  <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-950">
                        <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                        Proof-of-Resolution Evidence
                      </span>
                      <span className="rounded-full border border-emerald-300 bg-white px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">
                        Advisory: {verdictText}
                      </span>
                    </div>

                    {proofPhotoUrl && (
                      <div className="mt-3">
                        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-900">
                          Worker Proof-of-Resolution Photo (After)
                        </p>
                        <div className="overflow-hidden rounded-lg border border-emerald-200 bg-slate-900">
                          <img
                            src={proofPhotoUrl}
                            alt={`Worker proof-of-resolution for ${selectedIncident.tracking_code}`}
                            className="max-h-64 w-full object-contain"
                          />
                        </div>
                      </div>
                    )}

                    <p className="mt-2 text-xs leading-relaxed text-emerald-900">
                      {selectedIncident.evidence.reason}
                    </p>

                    {(selectedIncident.evidence.captured_at || hasDistance) && (
                      <p className="mt-1.5 font-mono text-[11px] text-emerald-800">
                        {selectedIncident.evidence.captured_at
                          ? `Uploaded ${formatTimestamp(selectedIncident.evidence.captured_at)}`
                          : ''}
                        {selectedIncident.evidence.captured_at && hasDistance ? ' · ' : ''}
                        {hasDistance
                          ? `${selectedIncident.evidence.distance_from_incident_m}m from incident pin`
                          : ''}
                      </p>
                    )}
                  </div>
                )
              })()}

              {/* Chronological Audit Timeline */}
              <div className="mt-6">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Incident Status Timeline
                </h3>
                <ol className="mt-3 space-y-3 border-l-2 border-slate-200 pl-4">
                  {(selectedIncident.events || []).map((ev) => (
                    <li key={ev.id} className="relative">
                      <span
                        className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-navy-900"
                        aria-hidden="true"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-navy-900">
                          {ev.new_status || ev.event_type}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {formatTimestamp(ev.created_at)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">{ev.note}</p>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Post-Closure Citizen Feedback (F12) */}
              {selectedIncident.status === 'Resolved' && (
                <div className="mt-6 border-t border-slate-200 pt-5">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-navy-900">
                    <MessageSquare className="h-4 w-4 text-civic-blue" aria-hidden="true" />
                    Citizen Post-Closure Confirmation (F12)
                  </h3>
                  {selectedIncident.feedback ? (
                    <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950">
                      <CheckCircle2 className="mr-1.5 inline h-4 w-4 text-emerald-700" aria-hidden="true" />
                      Feedback recorded:{' '}
                      <strong>
                        {selectedIncident.feedback.fixed
                          ? 'Confirmed Fixed'
                          : 'Requested Officer Review'}
                      </strong>
                      {selectedIncident.feedback.comment && ` — "${selectedIncident.feedback.comment}"`}
                    </div>
                  ) : (
                    <div className="mt-3 space-y-3">
                      <label htmlFor="feedback-comment" className="sr-only">
                        Optional feedback comment
                      </label>
                      <input
                        id="feedback-comment"
                        type="text"
                        value={feedbackComment}
                        onChange={(e) => setFeedbackComment(e.target.value)}
                        placeholder="Optional comment on the completed repair..."
                        className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900"
                      />
                      <div className="flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          disabled={feedbackSaving}
                          onClick={() => handleFeedback(true)}
                          className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-600"
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          Confirm Fixed
                        </button>
                        <button
                          type="button"
                          disabled={feedbackSaving}
                          onClick={() => handleFeedback(false)}
                          className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-950 hover:bg-amber-100"
                        >
                          Request Review
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </CitizenDashboardLayout>
  )
}
