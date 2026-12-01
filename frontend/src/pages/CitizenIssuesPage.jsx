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
import { ResilientImage } from '../components/ResilientImage'
import { WardInfoSection } from '../components/WardInfoSection'
import { useCivicAuth } from '../auth/authContext'
import { ISSUE_CATEGORIES, STATE_MACHINE_STEPS } from '../features/priority'
import {
  fetchCitizenIncidents,
  submitCitizenFeedback,
} from '../features/citizenStore'

const STATUS_BADGE = {
  Reported: 'border-[#D9DFE7] bg-[#F2F4F7] text-[#0E1116]',
  Assigned: 'border-[#B3CBFA] bg-[#E6EEFF] text-[#1D4FD8]',
  'In Progress': 'border-[#F7C9A3] bg-[#FFF0E3] text-[#B8480A]',
  'Verification Pending': 'border-[#0E1116] bg-[#FFD60A] text-[#0E1116]',
  Reopened: 'border-[#E5392F] bg-[#FEF2F2] text-[#7F1D1D]',
  Resolved: 'border-[#A9DDBB] bg-[#E6F7EC] text-[#0F7A38]',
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
      {/* Hero-style Page Header */}
      <div className="mb-5 flex flex-col justify-between gap-4 border-b-2 border-[#0E1116] pb-5 sm:mb-7 sm:flex-row sm:items-end sm:pb-6">
        <div className="min-w-0">
          <span className="cp-live">
            <i />
            Citizen Portal · Page 2
          </span>
          <h1 className="mt-3 text-[26px] font-black leading-[1.1] tracking-tight text-[#0E1116] sm:mt-4 sm:text-4xl">
            Reported Issue Status &amp; <span className="cp-hl">live timeline</span>.
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#3A4352] sm:mt-2.5 sm:text-[15px]">
            Track live workflow states, unique grouped reporter counts, resolution evidence, and
            post-closure verification.
          </p>
        </div>

        <Link to="/report" className="cp-btn p sm w-full shrink-0 sm:w-auto">
          <Camera className="h-4 w-4" aria-hidden="true" />
          New Live Camera Report
        </Link>
      </div>

      {/* Computed KPI Strip */}
      <dl className="mb-5 grid grid-cols-2 gap-2.5 sm:mb-7 sm:grid-cols-4 sm:gap-3.5">
        <div className="rounded-2xl border-2 border-[#0E1116] bg-white p-3 shadow-[4px_4px_0_#0E1116] sm:p-4">
          <dt className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#566070] sm:text-[11px]">
            Tracked Issues
          </dt>
          <dd className="mt-1 font-display text-2xl font-black tabular-nums text-[#0E1116] sm:mt-1.5 sm:text-3xl">
            {kpis.total}
          </dd>
        </div>
        <div className="rounded-2xl border-2 border-[#0E1116] bg-[#0E1116] p-3 text-white shadow-[4px_4px_0_#FFD60A] sm:p-4">
          <dt className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#AEB8C6] sm:text-[11px]">
            Active in Queue
          </dt>
          <dd className="mt-1 font-display text-2xl font-black tabular-nums text-[#FFD60A] sm:mt-1.5 sm:text-3xl">
            {kpis.active}
          </dd>
        </div>
        <div className="rounded-2xl border-2 border-[#0E1116] bg-[#FFF4B0] p-3 shadow-[4px_4px_0_#0E1116] sm:p-4">
          <dt className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#0E1116] sm:text-[11px]">
            Verification Pending
          </dt>
          <dd className="mt-1 font-display text-2xl font-black tabular-nums text-[#0E1116] sm:mt-1.5 sm:text-3xl">
            {kpis.pendingVerify}
          </dd>
        </div>
        <div className="rounded-2xl border-2 border-[#0E1116] bg-[#E6F7EC] p-3 shadow-[4px_4px_0_#0E1116] sm:p-4">
          <dt className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#0F7A38] sm:text-[11px]">
            Resolved
          </dt>
          <dd className="mt-1 font-display text-2xl font-black tabular-nums text-[#0F7A38] sm:mt-1.5 sm:text-3xl">
            {kpis.resolved}
          </dd>
        </div>
      </dl>

      {/* Filters & Search */}
      <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex flex-wrap gap-1.5 sm:gap-2"
          role="group"
          aria-label="Filter issues by status"
        >
          {['All', ...STATE_MACHINE_STEPS, 'Reopened'].map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={statusFilter === status}
              onClick={() => setStatusFilter(status)}
              className={`min-h-[40px] cursor-pointer rounded-full border-2 px-3 py-1.5 font-mono text-[11px] font-semibold transition-all sm:px-3.5 sm:text-[11.5px] ${
                statusFilter === status
                  ? 'border-[#0E1116] bg-[#FFD60A] text-[#0E1116] shadow-[3px_3px_0_#0E1116]'
                  : 'border-[#D9DFE7] bg-white text-[#566070] hover:border-[#0E1116] hover:bg-[#FFF4B0] hover:text-[#0E1116]'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0E1116]"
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
            className="min-h-[44px] w-full rounded-xl border-2 border-[#0E1116] bg-white pl-10 pr-3 font-mono text-xs font-semibold text-[#0E1116] placeholder:text-[#566070] focus:bg-[#FFF4B0]/25 focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <div className="cp-card raised p-10 text-center text-sm font-semibold text-[#566070]">
          Loading reported issues...
        </div>
      ) : filteredIncidents.length === 0 ? (
        <div className="cp-card raised p-10 text-center">
          <p className="font-display text-lg font-black text-[#0E1116]">
            No matching reported issues found
          </p>
          <p className="mt-1.5 text-xs text-[#566070]">
            Adjust your filter or submit a new live camera report on Page 1.
          </p>
          <Link to="/report" className="cp-btn p sm mt-5">
            <Camera className="h-4 w-4" aria-hidden="true" />
            Report an Issue
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 sm:gap-6 lg:grid-cols-12">
          {/* Left list: Issue Status Cards */}
          <div ref={listTopRef} className="min-w-0 scroll-mt-36 space-y-3.5 lg:col-span-5">
            {filteredIncidents.map((item) => {
              const isSelected = selectedIncident?.id === item.id
              const stepIdx = Math.max(0, STATE_MACHINE_STEPS.indexOf(item.status))
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectIssue(item.id)}
                  className={`w-full cursor-pointer overflow-hidden rounded-[18px] text-left transition-all ${
                    isSelected
                      ? 'border-2 border-[#0E1116] bg-white shadow-[5px_5px_0_#0E1116]'
                      : 'border-[1.5px] border-[#D9DFE7] bg-white hover:border-[#0E1116]'
                  }`}
                >
                  {isSelected && <div className="cp-hazard-bar" aria-hidden="true" />}
                  <div className="p-3.5 sm:p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className="break-all rounded-md border border-[#0E1116] bg-[#F2F4F7] px-2 py-0.5 font-mono text-xs font-bold text-[#0E1116]">
                          {item.tracking_code}
                        </span>
                        {item.is_demo && (
                          <span className="rounded border border-[#D9DFE7] bg-[#FAFBFC] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#566070]">
                            DEMO RECORD
                          </span>
                        )}
                      </div>
                      <span
                        className={`rounded-full border-[1.5px] px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                          STATUS_BADGE[item.status] || STATUS_BADGE.Reported
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>

                    <h2 className="mt-2.5 font-display text-[17px] font-extrabold text-[#0E1116]">
                      {getCategoryLabel(item.category)}
                    </h2>
                    <p className="mt-1 line-clamp-2 break-words text-xs leading-relaxed text-[#566070]">
                      {item.description}
                    </p>

                    {/* 5-step status progress bar */}
                    <div className="mt-3.5 grid grid-cols-5 gap-1.5" aria-hidden="true">
                      {STATE_MACHINE_STEPS.map((st, idx) => (
                        <div
                          key={st}
                          className={`h-2 rounded-full ${
                            idx <= stepIdx
                              ? item.status === 'Resolved'
                                ? 'bg-[#15A34A]'
                                : 'border border-[#0E1116] bg-[#FFD60A]'
                              : 'bg-[#E3E8EE]'
                          }`}
                        />
                      ))}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#566070]">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#0E1116]">
                        <Users className="h-3.5 w-3.5 text-[#0E1116]" aria-hidden="true" />
                        {item.reporter_count} unique reporter{item.reporter_count === 1 ? '' : 's'}
                      </span>
                      <div className="flex items-center gap-2">
                        {(item.evidence?.after_image_url || item.evidence?.afterPhotoUrl) && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#A9DDBB] bg-[#E6F7EC] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#0F7A38]">
                            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                            Proof Photo
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 font-mono text-[10.5px]">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          Updated {formatTimestamp(item.updated_at)}
                        </span>
                      </div>
                    </div>
                    {(item.ward_name_or_number || item.ward_incharge) && (
                      <p className="mt-2.5 truncate rounded-lg border border-[#D9DFE7] bg-[#F8F9FB] px-2.5 py-1.5 text-[11px] font-medium text-[#566070]">
                        Ward: <strong className="text-[#0E1116]">{item.ward_name_or_number}</strong>
                        {item.ward_incharge ? ` · In-charge: ${item.ward_incharge}` : ''}
                      </p>
                    )}
                  </div>
                </button>
              )
            })}
          </div>

          {/* Right detail: Timeline, GPS Attendance Record, Evidence & Feedback */}
          {selectedIncident && (
            <section
              ref={detailRef}
              aria-labelledby="detail-heading"
              className="cp-card raised min-w-0 scroll-mt-36 lg:col-span-7"
            >
              <div className="cp-hazard-bar" aria-hidden="true" />
              <div className="p-4 sm:p-6">
                <div className="mb-3 flex justify-end lg:hidden">
                  <button
                    type="button"
                    onClick={() =>
                      listTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                    className="cp-btn g sm w-full sm:w-auto"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    Back to Issue List
                  </button>
                </div>

                <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-[#D9DFE7] pb-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="break-all rounded-md border border-[#0E1116] bg-[#0E1116] px-2.5 py-0.5 font-mono text-xs font-bold text-[#FFD60A]">
                        {selectedIncident.tracking_code}
                      </span>
                      {selectedIncident.is_demo && (
                        <span className="rounded-full border border-[#D9DFE7] bg-[#F2F4F7] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#566070]">
                          DEMO RECORD ({dataSource})
                        </span>
                      )}
                    </div>
                    <h2
                      id="detail-heading"
                      className="mt-2 font-display text-xl font-black text-[#0E1116] sm:text-2xl"
                    >
                      {getCategoryLabel(selectedIncident.category)}
                    </h2>
                  </div>

                  <span
                    className={`rounded-full border-2 px-3 py-1 font-mono text-xs font-semibold ${
                      STATUS_BADGE[selectedIncident.status] || STATUS_BADGE.Reported
                    }`}
                  >
                    {selectedIncident.status}
                  </span>
                </div>

                <p className="mt-4 break-words text-[14.5px] leading-relaxed text-[#3A4352]">
                  {selectedIncident.description}
                </p>

                {/* Metadata Grid matching Landing Page facts strip */}
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-[14px] border-[1.5px] border-[#D9DFE7] bg-[#FAFBFC] p-3.5">
                    <p className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#566070]">
                      GPS Attendance
                    </p>
                    <p className="mt-1.5 flex items-center gap-1 font-mono text-xs font-bold text-[#0E1116]">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0E1116]" aria-hidden="true" />
                      {Number(selectedIncident.lat).toFixed(4)},{' '}
                      {Number(selectedIncident.lng).toFixed(4)}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-[#566070]">
                      Source: {selectedIncident.location_source?.toUpperCase()}{' '}
                      {selectedIncident.gps_accuracy ? `(±${selectedIncident.gps_accuracy}m)` : ''}
                    </p>
                  </div>

                  <div className="rounded-[14px] border-[1.5px] border-[#D9DFE7] bg-[#FAFBFC] p-3.5">
                    <p className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#566070]">
                      Grouped Reporters
                    </p>
                    <p className="mt-1.5 text-sm font-extrabold text-[#0E1116]">
                      {selectedIncident.reporter_count} unique citizen
                      {selectedIncident.reporter_count === 1 ? '' : 's'}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-[#566070]">
                      Severity: {selectedIncident.severity}/5
                    </p>
                  </div>

                  <div className="rounded-[14px] border-[1.5px] border-[#D9DFE7] bg-[#FAFBFC] p-3.5">
                    <p className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#566070]">
                      Assigned Department
                    </p>
                    <p className="mt-1.5 text-xs font-extrabold text-[#0E1116]">
                      {selectedIncident.department || 'Pending Ward Triage'}
                    </p>
                  </div>
                </div>

                <div className="cp-detail-stack">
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
                </div>

                {(selectedIncident.image_preview_url || selectedIncident.image_fallback_url) && (
                  <div className="mt-5">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#566070]">
                        Reported Issue Photo (Before)
                      </p>
                      <span className="rounded-md border border-[#0E1116] bg-[#FFD60A] px-2 py-0.5 font-mono text-[10px] font-bold text-[#0E1116]">
                        BEFORE
                      </span>
                    </div>
                    <div className="overflow-hidden rounded-2xl border-2 border-[#0E1116] bg-[#0E1116]">
                      <ResilientImage
                        src={selectedIncident.image_preview_url}
                        fallbackSrc={selectedIncident.image_fallback_url}
                        alt={`Submitted evidence for ${selectedIncident.tracking_code}`}
                        className="max-h-64 w-full object-contain"
                      />
                    </div>
                  </div>
                )}

                {/* Proof-of-Resolution Evidence Box */}
                {selectedIncident.evidence && (() => {
                  const proofPhotoUrl =
                    selectedIncident.evidence.after_image_url ||
                    selectedIncident.evidence.afterPhotoUrl
                  const proofFallbackUrl =
                    selectedIncident.evidence.after_image_fallback_url ||
                    selectedIncident.evidence.afterPhotoFallbackUrl ||
                    null
                  const verdictText = selectedIncident.evidence.verdict
                    ? `${selectedIncident.evidence.verdict[0].toUpperCase()}${selectedIncident.evidence.verdict.slice(1)}`
                    : 'Pending'
                  const hasDistance =
                    selectedIncident.evidence.distance_from_incident_m !== null &&
                    selectedIncident.evidence.distance_from_incident_m !== undefined

                  return (
                    <div className="mt-5 rounded-2xl border-2 border-[#0E1116] bg-[#E6F7EC] p-4 shadow-[4px_4px_0_#0E1116]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-display text-sm font-extrabold text-[#0F7A38]">
                          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                          Proof-of-Resolution Evidence
                        </span>
                        <span className="rounded-full border border-[#0E1116] bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#0F7A38]">
                          Advisory: {verdictText}
                        </span>
                      </div>

                      {(proofPhotoUrl || proofFallbackUrl) && (
                        <div className="mt-3">
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0F7A38]">
                              Worker Proof-of-Resolution Photo (After)
                            </p>
                            <span className="rounded-md border border-[#0E1116] bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-[#0F7A38]">
                              AFTER · VERIFIED
                            </span>
                          </div>
                          <div className="overflow-hidden rounded-xl border-2 border-[#0E1116] bg-[#0E1116]">
                            <ResilientImage
                              src={proofPhotoUrl}
                              fallbackSrc={proofFallbackUrl}
                              alt={`Worker proof-of-resolution for ${selectedIncident.tracking_code}`}
                              className="max-h-64 w-full object-contain"
                            />
                          </div>
                        </div>
                      )}

                      <p className="mt-2.5 text-xs leading-relaxed font-medium text-[#0E1116]">
                        {selectedIncident.evidence.reason}
                      </p>

                      {(selectedIncident.evidence.captured_at || hasDistance) && (
                        <p className="mt-1.5 font-mono text-[11px] font-semibold text-[#0F7A38]">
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
                  <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#566070]">
                    Incident Status Timeline
                  </h3>
                  <ol className="cp-tline mt-3.5 space-y-3.5">
                    {(selectedIncident.events || []).map((ev, idx, arr) => {
                      const isDone =
                        selectedIncident.status === 'Resolved' || idx < arr.length - 1
                      return (
                        <li key={ev.id} className="cp-tline-item">
                          <span
                            className={`cp-tline-dot ${isDone ? 'is-done' : ''}`}
                            aria-hidden="true"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-display text-xs font-extrabold text-[#0E1116]">
                              {ev.new_status || ev.event_type}
                            </span>
                            <span className="font-mono text-[11px] text-[#566070]">
                              {formatTimestamp(ev.created_at)}
                            </span>
                          </div>
                          <p className="mt-0.5 break-words text-xs text-[#566070]">{ev.note}</p>
                        </li>
                      )
                    })}
                  </ol>
                </div>

                {/* Post-Closure Citizen Feedback (F12) */}
                {selectedIncident.status === 'Resolved' && (
                  <div className="mt-6 border-t-2 border-dashed border-[#D9DFE7] pt-5">
                    <h3 className="flex items-center gap-2 font-display text-base font-extrabold text-[#0E1116]">
                      <MessageSquare className="h-4 w-4 text-[#0E1116]" aria-hidden="true" />
                      Citizen Post-Closure Confirmation (F12)
                    </h3>
                    {selectedIncident.feedback ? (
                      <div className="mt-3 rounded-xl border-2 border-[#0E1116] bg-[#E6F7EC] p-3.5 text-xs font-medium text-[#0E1116]">
                        <CheckCircle2
                          className="mr-1.5 inline h-4 w-4 text-[#15A34A]"
                          aria-hidden="true"
                        />
                        Feedback recorded:{' '}
                        <strong>
                          {selectedIncident.feedback.fixed
                            ? 'Confirmed Fixed'
                            : 'Requested Officer Review'}
                        </strong>
                        {selectedIncident.feedback.comment &&
                          ` — "${selectedIncident.feedback.comment}"`}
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
                          className="min-h-[44px] w-full rounded-xl border-2 border-[#D9DFE7] bg-[#FAFBFC] px-3.5 py-2 text-xs text-[#0E1116] focus:border-[#0E1116] focus:bg-white focus:outline-none"
                        />
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
                          <button
                            type="button"
                            disabled={feedbackSaving}
                            onClick={() => handleFeedback(true)}
                            className="cp-btn sm w-full border-[#0E1116] bg-[#15A34A] text-white shadow-[3px_3px_0_#0E1116] hover:bg-[#0F7A38] sm:w-auto"
                          >
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            Confirm Fixed
                          </button>
                          <button
                            type="button"
                            disabled={feedbackSaving}
                            onClick={() => handleFeedback(false)}
                            className="cp-btn g sm w-full sm:w-auto"
                          >
                            Request Review
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </CitizenDashboardLayout>
  )
}
