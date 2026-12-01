import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CircleMarker, MapContainer, Popup } from 'react-leaflet'
import {
  AlertTriangle,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  MapPin,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  UserPlus,
  Users,
} from 'lucide-react'
import { AdminDashboardLayout } from '../components/AdminDashboardLayout'
import { AccountabilityShareSection } from '../components/AccountabilityShareSection'
import { CivicTileLayer, MapViewportSync } from '../components/CivicMapLayers'
import { ResilientImage } from '../components/ResilientImage'
import { WardInfoSection } from '../components/WardInfoSection'
import { useCivicAuth } from '../auth/authContext'
import { ISSUE_CATEGORIES, SEVERITY_RUBRIC, STATE_MACHINE_STEPS } from '../features/priority'
import {
  deleteIssueWardInfo,
  fetchAdminIncidents,
  fetchAdminWards,
  fetchAdminWorkers,
  patchAdminIncident,
  reviewIncidentEvidence,
  saveIssueWardInfo,
} from '../features/adminStore'

const ALL_CATEGORIES = [
  ...ISSUE_CATEGORIES,
  {
    id: 'other',
    label: 'Other Civic Hazard',
    defaultSeverity: 2,
    department: 'General Municipal Operations',
  },
]

const STATUS_BADGE = {
  Reported: 'border-slate-300 bg-slate-100 text-slate-800',
  Assigned: 'border-sky-200 bg-sky-50 text-sky-900',
  'In Progress': 'border-amber-300 bg-amber-50 text-amber-900',
  'Verification Pending': 'border-amber-400 bg-amber-100 text-amber-950',
  Reopened: 'border-red-300 bg-red-50 text-red-900',
  Resolved: 'border-emerald-300 bg-emerald-50 text-emerald-900',
}

const TIER_COLORS = {
  Critical: '#DC2626',
  High: '#D97706',
  Normal: '#15803D',
}

function getCategoryLabel(categoryId) {
  return ALL_CATEGORIES.find((c) => c.id === categoryId)?.label || 'Other Civic Hazard'
}

export function AdminIssuesPage() {
  const { mode, getToken } = useCivicAuth()
  const isClerkMode = mode === 'clerk'

  const [incidents, setIncidents] = useState([])
  const [savedWards, setSavedWards] = useState([])
  const [workerCount, setWorkerCount] = useState(0)
  const [dataSource, setDataSource] = useState('local-demo')
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('All')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedId, setSelectedId] = useState(null)

  const [editCategory, setEditCategory] = useState('')
  const [editSeverity, setEditSeverity] = useState(3)
  const [overrideReason, setOverrideReason] = useState('')
  const [savingTriage, setSavingTriage] = useState(false)

  const [reviewReason, setReviewReason] = useState('')
  const [reviewError, setReviewError] = useState('')
  const [reviewing, setReviewing] = useState(false)
  const [actionMessage, setActionMessage] = useState('')
  const queueTopRef = useRef(null)
  const detailRef = useRef(null)

  const syncFormFromIncident = useCallback((inc) => {
    if (!inc) return
    setEditCategory(inc.category || 'pothole')
    setEditSeverity(inc.severity || 3)
    setOverrideReason(inc.override_reason || '')
    setReviewReason('')
    setReviewError('')
  }, [])

  const applyIncidents = useCallback(
    (res, preferredId = null) => {
      setIncidents(res.items)
      setDataSource(res.source)
      setSelectedId((prev) => {
        const targetId =
          (preferredId && res.items.some((i) => i.id === preferredId) && preferredId) ||
          (prev && res.items.some((i) => i.id === prev) && prev) ||
          res.items[0]?.id ||
          null
        const selectedObj = res.items.find((i) => i.id === targetId)
        syncFormFromIncident(selectedObj)
        return targetId
      })
      setLoading(false)
    },
    [syncFormFromIncident]
  )

  useEffect(() => {
    let active = true
    Promise.all([
      fetchAdminIncidents({ getToken, isClerkMode }),
      fetchAdminWorkers({ getToken, isClerkMode }),
      fetchAdminWards({ getToken, isClerkMode }).catch(() => ({ items: [] })),
    ]).then(([issueResult, workerResult, wardResult]) => {
      if (!active) return
      applyIncidents(issueResult)
      setWorkerCount(workerResult.items.length)
      setSavedWards(wardResult.items || [])
    })
    return () => {
      active = false
    }
  }, [getToken, isClerkMode, applyIncidents])

  const filteredIncidents = useMemo(() => {
    return incidents.filter((item) => {
      const matchesStatus = statusFilter === 'All' || item.status === statusFilter
      const matchesCat = categoryFilter === 'all' || item.category === categoryFilter
      const q = searchQuery.trim().toLowerCase()
      const matchesSearch =
        !q ||
        item.tracking_code?.toLowerCase().includes(q) ||
        getCategoryLabel(item.category).toLowerCase().includes(q) ||
        item.description?.toLowerCase().includes(q)
      return matchesStatus && matchesCat && matchesSearch
    })
  }, [incidents, statusFilter, categoryFilter, searchQuery])

  const selectedIncident = useMemo(
    () =>
      filteredIncidents.find((i) => i.id === selectedId) ||
      incidents.find((i) => i.id === selectedId) ||
      filteredIncidents[0] ||
      null,
    [filteredIncidents, incidents, selectedId]
  )

  const handleSelectIncident = (item) => {
    setSelectedId(item.id)
    setActionMessage('')
    syncFormFromIncident(item)
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      requestAnimationFrame(() => {
        detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    }
  }

  const kpis = useMemo(() => {
    const total = incidents.length
    const unassigned = incidents.filter((i) => i.status === 'Reported').length
    const critical = incidents.filter(
      (i) => i.status !== 'Resolved' && (i.priority?.tier === 'Critical' || i.severity === 5)
    ).length
    const pendingVerify = incidents.filter((i) => i.status === 'Verification Pending').length
    const reopened = incidents.filter((i) => i.status === 'Reopened').length
    const resolved = incidents.filter((i) => i.status === 'Resolved').length
    return { total, unassigned, critical, pendingVerify, reopened, resolved }
  }, [incidents])

  const mapCenter = useMemo(() => {
    if (selectedIncident?.lat && selectedIncident?.lng) {
      return [selectedIncident.lat, selectedIncident.lng]
    }
    return [28.6139, 77.209]
  }, [selectedIncident])

  const handleSaveTriage = async (e) => {
    e.preventDefault()
    if (!selectedIncident || savingTriage) return
    setSavingTriage(true)
    setActionMessage('')
    try {
      await patchAdminIncident({
        incidentId: selectedIncident.id,
        category: editCategory,
        severity: Number(editSeverity),
        overrideReason,
        getToken,
        isClerkMode,
      })
      const refreshed = await fetchAdminIncidents({ getToken, isClerkMode })
      applyIncidents(refreshed, selectedIncident.id)
      setActionMessage(`Updated triage & 40:30:30 score for ${selectedIncident.tracking_code}.`)
    } finally {
      setSavingTriage(false)
    }
  }

  const handleEvidenceReview = async (decision) => {
    if (!selectedIncident || reviewing) return
    if (decision === 'reopen' && !reviewReason.trim()) {
      setReviewError('A mandatory reason is required when reopening an incident.')
      return
    }
    setReviewError('')
    setReviewing(true)
    setActionMessage('')
    try {
      await reviewIncidentEvidence({
        incidentId: selectedIncident.id,
        evidenceId: selectedIncident.evidence?.id || 'evd-manual',
        decision,
        reason: reviewReason,
        getToken,
        isClerkMode,
      })
      const refreshed = await fetchAdminIncidents({ getToken, isClerkMode })
      applyIncidents(refreshed, selectedIncident.id)
      setActionMessage(
        decision === 'approve'
          ? `Approved closure for ${selectedIncident.tracking_code} (Resolved).`
          : `Reopened ${selectedIncident.tracking_code} as Reopened.`
      )
    } finally {
      setReviewing(false)
    }
  }

  const handleSaveWardInfo = async ({ ward_id, ward_name_or_number, ward_incharge, isEdit }) => {
    if (!selectedIncident) return
    setActionMessage('')
    await saveIssueWardInfo({
      incidentId: selectedIncident.id,
      wardId: ward_id,
      wardNameOrNumber: ward_name_or_number,
      wardIncharge: ward_incharge,
      isEdit,
      getToken,
      isClerkMode,
    })
    const refreshed = await fetchAdminIncidents({ getToken, isClerkMode })
    applyIncidents(refreshed, selectedIncident.id)
    setActionMessage(
      `${isEdit ? 'Updated' : 'Saved'} ward info for ${selectedIncident.tracking_code}.`
    )
  }

  const handleDeleteWardInfo = async () => {
    if (!selectedIncident) return
    setActionMessage('')
    await deleteIssueWardInfo({
      incidentId: selectedIncident.id,
      getToken,
      isClerkMode,
    })
    const refreshed = await fetchAdminIncidents({ getToken, isClerkMode })
    applyIncidents(refreshed, selectedIncident.id)
    setActionMessage(`Removed ward info for ${selectedIncident.tracking_code}.`)
  }

  return (
    <AdminDashboardLayout issueCount={incidents.length} workerCount={workerCount}>
      <div className="mb-6 flex flex-col justify-between gap-4 border-b-2 border-[#0E1116] pb-5 sm:flex-row sm:items-end">
        <div>
          <span className="cp-live">
            <i />
            Admin Dashboard · Page 1
          </span>
          <h1 className="mt-3 text-3xl font-black tracking-tight text-[#0E1116] sm:text-4xl">
            All Citizen Reported Issues &amp; <span className="cp-hl">Ranked Triage</span>.
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#3A4352]">
            Live queue synced from Citizen Dashboard reports, ranked by the 40:30:30 priority
            formula. Inspect any issue or jump to the Workers page to assign a crew.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="rounded-xl border-2 border-[#0E1116] bg-white px-3 py-1.5 font-mono text-xs font-bold text-[#0E1116] shadow-[3px_3px_0_#0E1116]">
            Source: {dataSource === 'api' ? 'Live Node API' : 'Synced Citizen Store'}
          </span>
          <Link to="/admin/workers" className="cp-btn p sm">
            <Users className="h-4 w-4" aria-hidden="true" />
            Manage Workers &amp; Assign
          </Link>
        </div>
      </div>

      {/* Computed KPI Strip matching Citizen Portal */}
      <dl className="mb-6 grid grid-cols-2 gap-2.5 sm:grid-cols-5 sm:gap-3">
        <div className="col-span-2 rounded-2xl border-2 border-[#0E1116] bg-white p-3.5 sm:col-span-1 sm:p-4">
          <dt className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#566070]">
            All Citizen Issues
          </dt>
          <dd className="mt-1.5 font-display text-3xl font-black tabular-nums text-[#0E1116]">
            {kpis.total}
          </dd>
        </div>
        <div className="rounded-2xl border-2 border-[#0E1116] bg-[#0E1116] p-4 text-white">
          <dt className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#AEB8C6]">
            Unassigned (Reported)
          </dt>
          <dd className="mt-1.5 font-display text-3xl font-black tabular-nums text-[#FFD60A]">
            {kpis.unassigned}
          </dd>
        </div>
        <div className="rounded-2xl border-2 border-[#0E1116] bg-[#FEF2F2] p-4">
          <dt className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#991B1B]">
            Critical Priority
          </dt>
          <dd className="mt-1.5 font-display text-3xl font-black tabular-nums text-[#E5392F]">
            {kpis.critical}
          </dd>
        </div>
        <div className="rounded-2xl border-2 border-[#0E1116] bg-[#FFF4B0] p-4">
          <dt className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0E1116]">
            Verification Pending
          </dt>
          <dd className="mt-1.5 font-display text-3xl font-black tabular-nums text-[#0E1116]">
            {kpis.pendingVerify}
          </dd>
        </div>
        <div className="rounded-2xl border-2 border-[#0E1116] bg-[#E6F7EC] p-4">
          <dt className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0F7A38]">
            Resolved
          </dt>
          <dd className="mt-1.5 font-display text-3xl font-black tabular-nums text-[#0F7A38]">
            {kpis.resolved}
          </dd>
        </div>
      </dl>

      {/* Filters & Search */}
      <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
          role="group"
          aria-label="Filter by status"
        >
          {['All', ...STATE_MACHINE_STEPS, 'Reopened'].map((status) => (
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
              {status === 'Reopened' && kpis.reopened > 0 ? ` (${kpis.reopened})` : ''}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="admin-cat-filter" className="sr-only">
            Filter by category
          </label>
          <select
            id="admin-cat-filter"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-navy-900 sm:min-h-[40px] sm:w-auto"
          >
            <option value="all">All Categories</option>
            {ALL_CATEGORIES.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.label}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-56">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <label htmlFor="admin-search" className="sr-only">
              Search citizen issues
            </label>
            <input
              id="admin-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search code or issue..."
              className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-xs text-slate-900"
            />
          </div>
        </div>
      </div>

      {/* Synchronized Single-Marker Incident Map */}
      <section
        aria-label="Synchronized incident priority map"
        className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 text-xs">
          <span className="font-bold text-navy-900">
            Synchronized Incident Map (1 marker per grouped incident)
          </span>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-red-600" aria-hidden="true" /> Critical
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-600" aria-hidden="true" /> High
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-700" aria-hidden="true" /> Normal
            </span>
          </div>
        </div>
        <div className="h-56 w-full sm:h-64">
          <MapContainer
            center={mapCenter}
            zoom={14}
            className="h-full w-full"
            scrollWheelZoom={false}
            style={{ backgroundColor: '#e2e8f0' }}
          >
            <CivicTileLayer />
            <MapViewportSync lat={mapCenter[0]} lng={mapCenter[1]} />
            {filteredIncidents.map((item) => {
              const color = TIER_COLORS[item.priority?.tier] || TIER_COLORS.Normal
              const isSelected = selectedIncident?.id === item.id
              return (
                <CircleMarker
                  key={item.id}
                  center={[item.lat, item.lng]}
                  radius={isSelected ? 11 : 8}
                  pathOptions={{
                    color: isSelected ? '#0F172A' : color,
                    fillColor: color,
                    fillOpacity: 0.85,
                    weight: isSelected ? 3 : 1.5,
                  }}
                  eventHandlers={{
                    click: () => handleSelectIncident(item),
                  }}
                >
                  <Popup>
                    <div className="text-xs">
                      <strong>{item.tracking_code}</strong> · {item.status}
                      <br />
                      {getCategoryLabel(item.category)} ({item.priority?.total}/100)
                    </div>
                  </Popup>
                </CircleMarker>
              )
            })}
          </MapContainer>
        </div>
      </section>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          Loading citizen issues...
        </div>
      ) : filteredIncidents.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          No citizen issues match the selected filters.
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Ranked Queue */}
          <div ref={queueTopRef} className="scroll-mt-32 space-y-3 lg:col-span-6">
            {filteredIncidents.map((item) => {
              const isSelected = selectedIncident?.id === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectIncident(item)}
                  className={`w-full cursor-pointer rounded-2xl border p-4 text-left transition-all ${
                    isSelected
                      ? 'border-navy-900 bg-white shadow-sm ring-1 ring-navy-900'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-civic-blue">
                        {item.tracking_code}
                      </span>
                      <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-navy-900">
                        Score {item.priority?.total} ({item.priority?.tier})
                      </span>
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

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-civic-blue" aria-hidden="true" />
                      {item.reporter_count} unique reporter{item.reporter_count === 1 ? '' : 's'}
                    </span>
                    <span className="font-semibold text-navy-900">
                      {item.assigned_worker_name
                        ? `Assigned: ${item.assigned_worker_name}`
                        : 'Unassigned — needs crew'}
                    </span>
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

          {/* Right Inspector & Triage Controls */}
          {selectedIncident && (
            <section
              ref={detailRef}
              aria-labelledby="admin-detail-heading"
              className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6 lg:col-span-6"
            >
              <div className="mb-3 flex justify-end lg:hidden">
                <button
                  type="button"
                  onClick={() =>
                    queueTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-navy-900"
                >
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  Back to Issue Queue
                </button>
              </div>
              {actionMessage && (
                <div
                  role="status"
                  className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-900"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{actionMessage}</span>
                </div>
              )}

              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <span className="font-mono text-sm font-extrabold text-civic-blue">
                    {selectedIncident.tracking_code}
                  </span>
                  <h2
                    id="admin-detail-heading"
                    className="mt-1 font-display text-xl font-extrabold text-navy-900"
                  >
                    {getCategoryLabel(selectedIncident.category)}
                  </h2>
                </div>
                <Link
                  to={`/admin/workers?issueId=${selectedIncident.id}`}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-navy-800"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  {selectedIncident.assigned_worker_name ? 'Reassign Worker' : 'Assign Worker'}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <p className="mt-3 text-sm text-slate-700">{selectedIncident.description}</p>

              {/* Location & Priority Breakdown */}
              <div className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
                <div className="text-xs">
                  <p className="font-bold uppercase tracking-wider text-slate-500">Location &amp; Crew</p>
                  <p className="mt-1 flex items-center gap-1 font-mono font-semibold text-navy-900">
                    <MapPin className="h-3.5 w-3.5 text-civic-blue" aria-hidden="true" />
                    {Number(selectedIncident.lat).toFixed(5)},{' '}
                    {Number(selectedIncident.lng).toFixed(5)}
                  </p>
                  <p className="mt-1 text-slate-600">
                    Assigned:{' '}
                    <strong className="text-navy-900">
                      {selectedIncident.assigned_worker_name || 'Unassigned'}
                    </strong>
                  </p>
                </div>

                <div className="text-xs">
                  <p className="font-bold uppercase tracking-wider text-slate-500">
                    40:30:30 Score ({selectedIncident.priority?.total}/100)
                  </p>
                  <p className="mt-1 font-mono text-slate-700">
                    Sev {selectedIncident.priority?.severityPoints} + Rep{' '}
                    {selectedIncident.priority?.reporterPoints} + Age{' '}
                    {selectedIncident.priority?.agingPoints}
                  </p>
                  <p className="mt-1 text-slate-600">
                    {selectedIncident.reporter_count} unique reporters ·{' '}
                    {selectedIncident.waiting_days}d waiting
                  </p>
                </div>
              </div>

              <WardInfoSection
                key={`${selectedIncident.id}:${selectedIncident.ward_name_or_number || ''}:${selectedIncident.ward_incharge || ''}`}
                wardId={selectedIncident.ward_id}
                wardNameOrNumber={selectedIncident.ward_name_or_number}
                wardIncharge={selectedIncident.ward_incharge}
                wardInchargePhotoUrl={selectedIncident.ward_incharge_photo_url}
                savedWards={savedWards}
                editable
                onSave={handleSaveWardInfo}
                onDelete={handleDeleteWardInfo}
              />

              <AccountabilityShareSection
                key={`acc-${selectedIncident.id}:${selectedIncident.ward_name_or_number || ''}:${selectedIncident.ward_incharge || ''}`}
                incident={selectedIncident}
                getToken={getToken}
                isClerkMode={isClerkMode}
              />

              {(selectedIncident.status === 'Reopened' || selectedIncident.evidence) && (
                <div
                  className={`mt-5 rounded-xl border p-4 ${
                    selectedIncident.status === 'Reopened'
                      ? 'border-red-300 bg-red-50/75'
                      : selectedIncident.status === 'Resolved'
                        ? 'border-emerald-300 bg-emerald-50/75'
                        : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p
                      className={`text-xs font-extrabold uppercase tracking-wider ${
                        selectedIncident.status === 'Reopened'
                          ? 'text-red-900'
                          : selectedIncident.status === 'Resolved'
                            ? 'text-emerald-900'
                            : 'text-navy-900'
                      }`}
                    >
                      {selectedIncident.status === 'Reopened'
                        ? 'Reopened — AI Before/After or GPS Mismatch'
                        : selectedIncident.status === 'Resolved'
                          ? 'AI Verified Resolution (Before vs After)'
                          : 'Submitted Proof-of-Resolution Comparison'}
                    </p>
                    {selectedIncident.evidence?.verdict && (
                      <span className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 font-mono text-[11px] font-bold text-navy-900">
                        Verdict: {selectedIncident.evidence.verdict}
                      </span>
                    )}
                  </div>

                  {selectedIncident.evidence && (
                    <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-semibold">
                      {typeof selectedIncident.evidence.same_place === 'boolean' && (
                        <span
                          className={`rounded-md border px-2 py-0.5 ${
                            selectedIncident.evidence.same_place
                              ? 'border-emerald-300 bg-white text-emerald-900'
                              : 'border-red-300 bg-white text-red-800'
                          }`}
                        >
                          Photo Match: {selectedIncident.evidence.same_place ? 'Same Location' : 'Mismatch'}
                        </span>
                      )}
                      {typeof selectedIncident.evidence.issue_resolved === 'boolean' && (
                        <span
                          className={`rounded-md border px-2 py-0.5 ${
                            selectedIncident.evidence.issue_resolved
                              ? 'border-emerald-300 bg-white text-emerald-900'
                              : 'border-red-300 bg-white text-red-800'
                          }`}
                        >
                          Issue Resolved: {selectedIncident.evidence.issue_resolved ? 'Yes' : 'No'}
                        </span>
                      )}
                      {selectedIncident.evidence.distance_from_incident_m !== null &&
                        selectedIncident.evidence.distance_from_incident_m !== undefined && (
                          <span
                            className={`rounded-md border px-2 py-0.5 font-mono ${
                              selectedIncident.evidence.distance_from_incident_m <= 50
                                ? 'border-emerald-300 bg-white text-emerald-900'
                                : 'border-red-300 bg-white text-red-800'
                            }`}
                          >
                            GPS: {selectedIncident.evidence.distance_from_incident_m}m (
                            {selectedIncident.evidence.distance_from_incident_m <= 50
                              ? '≤ 50m OK'
                              : 'Location Mismatch'})
                          </span>
                        )}
                    </div>
                  )}

                  {selectedIncident.evidence?.reason && (
                    <p className="mt-2 text-xs leading-relaxed text-slate-800">
                      {selectedIncident.evidence.reason}
                    </p>
                  )}

                  {(selectedIncident.image_preview_url ||
                    selectedIncident.image_fallback_url ||
                    selectedIncident.evidence?.after_image_url ||
                    selectedIncident.evidence?.after_image_fallback_url) && (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {(selectedIncident.image_preview_url ||
                        selectedIncident.image_fallback_url) && (
                        <div>
                          <p className="mb-1 font-mono text-[10px] font-bold uppercase text-slate-600">
                            Before (Citizen Photo)
                          </p>
                          <div className="overflow-hidden rounded-lg border border-slate-300 bg-slate-900">
                            <ResilientImage
                              src={selectedIncident.image_preview_url}
                              fallbackSrc={selectedIncident.image_fallback_url}
                              alt={`Before photo for ${selectedIncident.tracking_code}`}
                              className="h-40 w-full object-contain"
                            />
                          </div>
                        </div>
                      )}
                      {(selectedIncident.evidence?.after_image_url ||
                        selectedIncident.evidence?.after_image_fallback_url) && (
                        <div>
                          <p className="mb-1 font-mono text-[10px] font-bold uppercase text-slate-600">
                            After (Worker Proof Photo)
                          </p>
                          <div className="overflow-hidden rounded-lg border border-slate-300 bg-slate-900">
                            <ResilientImage
                              src={selectedIncident.evidence.after_image_url}
                              fallbackSrc={selectedIncident.evidence.after_image_fallback_url}
                              alt={`After proof for ${selectedIncident.tracking_code}`}
                              className="h-40 w-full object-contain"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {selectedIncident.status === 'Reopened' && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-red-200 pt-3">
                      <span className="text-xs font-bold text-red-900">
                        Action needed: reassign crew to capture valid proof at the incident site.
                      </span>
                      <Link
                        to={`/admin/workers?issueId=${selectedIncident.id}`}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-red-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-red-600"
                      >
                        <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        Reassign Worker
                      </Link>
                    </div>
                  )}
                </div>
              )}

              {(selectedIncident.image_preview_url || selectedIncident.image_fallback_url) &&
                !selectedIncident.evidence && (
                <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                  <ResilientImage
                    src={selectedIncident.image_preview_url}
                    fallbackSrc={selectedIncident.image_fallback_url}
                    alt={`Citizen submission for ${selectedIncident.tracking_code}`}
                    className="max-h-52 w-full object-contain"
                  />
                </div>
              )}

              {/* Category & Severity Correction Form */}
              <form
                onSubmit={handleSaveTriage}
                className="mt-5 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-navy-900">
                  <ShieldAlert className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  Triage Correction &amp; Severity Override
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="admin-edit-cat" className="block text-xs font-semibold text-slate-700">
                      Category
                    </label>
                    <select
                      id="admin-edit-cat"
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-navy-900"
                    >
                      {ALL_CATEGORIES.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="admin-edit-sev" className="block text-xs font-semibold text-slate-700">
                      Severity (1–5 Rubric)
                    </label>
                    <select
                      id="admin-edit-sev"
                      value={editSeverity}
                      onChange={(e) => setEditSeverity(Number(e.target.value))}
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-navy-900"
                    >
                      {[1, 2, 3, 4, 5].map((sev) => (
                        <option key={sev} value={sev}>
                          {sev} — {SEVERITY_RUBRIC[sev]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="admin-override-reason" className="block text-xs font-semibold text-slate-700">
                    Override / Audit Reason (optional unless Severity 5)
                  </label>
                  <input
                    id="admin-override-reason"
                    type="text"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="e.g., School crossing hazard override"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingTriage}
                  className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-navy-900 bg-white px-4 py-2 text-xs font-bold text-navy-900 hover:bg-slate-100 sm:min-h-[40px] sm:w-auto"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  {savingTriage ? 'Saving...' : 'Save Triage Update'}
                </button>
              </form>

              {/* Proof-of-Resolution Officer Review */}
              {selectedIncident.status === 'Verification Pending' && (
                <div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4">
                  <p className="text-xs font-extrabold text-amber-950">
                    Proof-of-Resolution Awaiting Officer Decision
                  </p>
                  <p className="mt-1 text-xs text-amber-900">
                    Advisory verdict:{' '}
                    <strong>{selectedIncident.evidence?.verdict || 'Pending'}</strong> —{' '}
                    {selectedIncident.evidence?.reason || 'Review submitted worker evidence.'}
                  </p>

                  {(selectedIncident.evidence?.after_image_url ||
                    selectedIncident.evidence?.after_image_fallback_url) && (
                    <div className="mt-3 overflow-hidden rounded-lg border border-amber-200 bg-slate-900">
                      <ResilientImage
                        src={selectedIncident.evidence.after_image_url}
                        fallbackSrc={selectedIncident.evidence.after_image_fallback_url}
                        alt="Worker after-resolution evidence"
                        className="max-h-48 w-full object-contain"
                      />
                    </div>
                  )}

                  <div className="mt-3">
                    <label htmlFor="review-reason" className="block text-xs font-semibold text-amber-950">
                      Review Note / Reopen Reason (required to reopen)
                    </label>
                    <input
                      id="review-reason"
                      type="text"
                      value={reviewReason}
                      onChange={(e) => setReviewReason(e.target.value)}
                      placeholder="Confirm clean site or explain why reopening..."
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-amber-300 bg-white px-3 text-xs text-slate-900"
                    />
                  </div>

                  {reviewError && (
                    <p role="alert" className="mt-2 flex items-center gap-1 text-xs font-bold text-red-700">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      {reviewError}
                    </p>
                  )}

                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                    <button
                      type="button"
                      disabled={reviewing}
                      onClick={() => handleEvidenceReview('approve')}
                      className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-600 sm:min-h-[40px]"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Approve &amp; Mark Resolved
                    </button>
                    <button
                      type="button"
                      disabled={reviewing}
                      onClick={() => handleEvidenceReview('reopen')}
                      className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-red-300 bg-white px-4 py-2 text-xs font-bold text-red-800 hover:bg-red-50 sm:min-h-[40px]"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Reopen to In Progress
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </AdminDashboardLayout>
  )
}
