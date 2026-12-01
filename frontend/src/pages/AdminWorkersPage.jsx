import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  HardHat,
  MapPin,
  ShieldAlert,
  UserCheck,
} from 'lucide-react'
import { AdminDashboardLayout } from '../components/AdminDashboardLayout'
import { useCivicAuth } from '../auth/authContext'
import { ISSUE_CATEGORIES } from '../features/priority'
import {
  assignWorkerToIncident,
  fetchAdminIncidents,
  fetchAdminWorkers,
} from '../features/adminStore'

function getCategoryLabel(categoryId) {
  return ISSUE_CATEGORIES.find((c) => c.id === categoryId)?.label || 'Other Civic Hazard'
}

export function AdminWorkersPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { mode, getToken } = useCivicAuth()
  const isClerkMode = mode === 'clerk'

  const [incidents, setIncidents] = useState([])
  const [workers, setWorkers] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedIssueId, setSelectedIssueId] = useState(() => searchParams.get('issueId') || '')
  const [assigningWorkerId, setAssigningWorkerId] = useState(null)
  const [assignmentConfirmation, setAssignmentConfirmation] = useState(null)

  const loadIssues = useCallback(
    async (preferredId = null) => {
      const res = await fetchAdminIncidents({ getToken, isClerkMode })
      setIncidents(res.items)
      setSelectedIssueId((prev) => {
        const candidate = preferredId || prev || searchParams.get('issueId')
        if (candidate && res.items.some((i) => i.id === candidate)) return candidate
        const firstUnassigned = res.items.find(
          (i) => i.status === 'Reported' || (!i.assigned_worker_name && i.status !== 'Resolved')
        )
        return firstUnassigned?.id || res.items[0]?.id || ''
      })
      setLoading(false)
    },
    [getToken, isClerkMode, searchParams]
  )

  useEffect(() => {
    let active = true
    Promise.all([
      fetchAdminIncidents({ getToken, isClerkMode }),
      fetchAdminWorkers({ getToken, isClerkMode }),
    ]).then(([issueResult, workerResult]) => {
        if (!active) return
        setIncidents(issueResult.items)
        setWorkers(workerResult.items)
        const queryId = searchParams.get('issueId')
        const validQuery = queryId && issueResult.items.some((i) => i.id === queryId)
        const firstOpen = issueResult.items.find((i) => i.status !== 'Resolved')
        setSelectedIssueId(validQuery ? queryId : firstOpen?.id || issueResult.items[0]?.id || '')
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [getToken, isClerkMode, searchParams])

  const assignableIssues = useMemo(
    () => incidents.filter((item) => item.status !== 'Resolved'),
    [incidents]
  )

  const selectedIssue = useMemo(
    () => incidents.find((item) => item.id === selectedIssueId) || null,
    [incidents, selectedIssueId]
  )

  const workerLoads = useMemo(() => {
    const map = new Map()
    workers.forEach((w) => map.set(w.id, []))
    incidents.forEach((inc) => {
      if (inc.status === 'Resolved') return
      const match = workers.find(
        (w) =>
          w.id === inc.assigned_worker ||
          (inc.assigned_worker_name && inc.assigned_worker_name.includes(w.display_name))
      )
      if (match) {
        map.get(match.id).push(inc)
      }
    })
    return map
  }, [incidents, workers])

  const handleAssign = async (worker) => {
    if (!selectedIssue || assigningWorkerId) return
    setAssigningWorkerId(worker.id)
    setAssignmentConfirmation(null)
    try {
      await assignWorkerToIncident({
        incidentId: selectedIssue.id,
        worker,
        department: worker.department,
        getToken,
        isClerkMode,
      })
      await loadIssues(selectedIssue.id)
      setAssignmentConfirmation({
        trackingCode: selectedIssue.tracking_code,
        workerName: `${worker.display_name} (${worker.crew_code})`,
        department: worker.department,
      })
    } finally {
      setAssigningWorkerId(null)
    }
  }

  return (
    <AdminDashboardLayout issueCount={incidents.length} workerCount={workers.length}>
      <div className="mb-6 flex flex-col justify-between gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-civic-blue">
            Admin Dashboard · Page 2
          </p>
          <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-navy-900 sm:text-3xl">
            Field Workers Directory &amp; Issue Assignment
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Select a citizen-reported issue below and assign it to an active municipal field worker.
            Assignments immediately sync to the Worker Dashboard and Citizen status timeline.
          </p>
        </div>

        <Link
          to="/admin"
          className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-navy-900 hover:bg-slate-50 sm:min-h-[42px] sm:w-auto"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to All Citizen Issues
        </Link>
      </div>

      {assignmentConfirmation && (
        <div
          role="status"
          className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-emerald-300 bg-emerald-50 p-5 text-emerald-950 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" aria-hidden="true" />
            <div>
              <p className="text-sm font-extrabold">
                Assigned {assignmentConfirmation.trackingCode} to {assignmentConfirmation.workerName}
              </p>
              <p className="mt-0.5 text-xs text-emerald-900">
                Department: {assignmentConfirmation.department} · Status updated to{' '}
                <strong>Assigned</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              to="/worker"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2 text-xs font-bold text-white hover:bg-navy-800"
            >
              View in Worker Dashboard
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}

      {/* Target Issue Picker */}
      <section
        aria-labelledby="target-issue-heading"
        className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex-1">
            <label
              id="target-issue-heading"
              htmlFor="issue-assign-select"
              className="block text-xs font-bold uppercase tracking-wider text-civic-blue"
            >
              Step 1 · Choose Citizen Issue to Assign
            </label>
            {loading ? (
              <p className="mt-2 text-sm text-slate-600">Loading issues...</p>
            ) : assignableIssues.length === 0 ? (
              <p className="mt-2 text-sm text-slate-600">
                All citizen issues are currently Resolved. Submit a new issue in Citizen Dashboard to
                assign.
              </p>
            ) : (
              <select
                id="issue-assign-select"
                value={selectedIssueId}
                onChange={(e) => {
                  setSelectedIssueId(e.target.value)
                  setSearchParams(e.target.value ? { issueId: e.target.value } : {})
                  setAssignmentConfirmation(null)
                }}
                className="mt-2 block min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-navy-900"
              >
                {assignableIssues.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.tracking_code} — {getCategoryLabel(item.category)} [{item.status}] · Score{' '}
                    {item.priority?.total} ({item.priority?.tier})
                  </option>
                ))}
              </select>
            )}
          </div>

          {selectedIssue && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs lg:w-96">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-extrabold text-civic-blue">
                  {selectedIssue.tracking_code}
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-amber-800">
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  {selectedIssue.priority?.tier} ({selectedIssue.priority?.total}/100)
                </span>
              </div>
              <p className="mt-1 line-clamp-2 text-slate-700">{selectedIssue.description}</p>
              <p className="mt-1.5 flex items-center gap-1 font-mono text-[11px] text-slate-500">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {Number(selectedIssue.lat).toFixed(4)}, {Number(selectedIssue.lng).toFixed(4)} ·
                Current:{' '}
                <strong className="text-navy-900">
                  {selectedIssue.assigned_worker_name || 'Unassigned'}
                </strong>
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Workers Directory Grid */}
      <section aria-labelledby="workers-list-heading">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="workers-list-heading" className="font-display text-lg font-bold text-navy-900">
            Step 2 · Select Field Worker to Assign ({workers.length} Active)
          </h2>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {workers.map((worker) => {
            const activeTasks = workerLoads.get(worker.id) || []
            const isAlreadyAssignedHere =
              selectedIssue?.assigned_worker === worker.id ||
              selectedIssue?.assigned_worker_name?.includes(worker.display_name)
            const categoryDepartmentMatch =
              selectedIssue &&
              ISSUE_CATEGORIES.find((c) => c.id === selectedIssue.category)?.department ===
                worker.department

            return (
              <article
                key={worker.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-xs transition-colors sm:p-6 ${
                  isAlreadyAssignedHere
                    ? 'border-emerald-500 ring-1 ring-emerald-500'
                    : 'border-slate-200 hover:border-navy-900/40'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-white">
                        <HardHat className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="font-display text-lg font-bold text-navy-900">
                          {worker.display_name}
                        </h3>
                        <p className="font-mono text-xs font-semibold text-slate-600">
                          {worker.crew_code} · {worker.zone}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-navy-900">
                        {activeTasks.length} active task{activeTasks.length === 1 ? '' : 's'}
                      </span>
                      {categoryDepartmentMatch && (
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-900">
                          Recommended Dept Match
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="mt-4 text-xs font-semibold text-slate-700">
                    Department: <span className="text-navy-900">{worker.department}</span>
                  </p>

                  <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                    <p className="font-bold text-slate-600">Current Assigned Queue:</p>
                    {activeTasks.length === 0 ? (
                      <p className="mt-1 text-slate-500">Available — no active tasks</p>
                    ) : (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {activeTasks.map((t) => (
                          <span
                            key={t.id}
                            className="rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-navy-900"
                          >
                            {t.tracking_code} ({t.status})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-5 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    disabled={!selectedIssue || assigningWorkerId === worker.id || isAlreadyAssignedHere}
                    onClick={() => handleAssign(worker)}
                    className={`inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors disabled:cursor-not-allowed ${
                      isAlreadyAssignedHere
                        ? 'border border-emerald-300 bg-emerald-50 text-emerald-900'
                        : 'bg-navy-900 text-white hover:bg-navy-800 disabled:opacity-50'
                    }`}
                  >
                    <UserCheck className="h-4 w-4" aria-hidden="true" />
                    {isAlreadyAssignedHere
                      ? `Currently Assigned to ${selectedIssue?.tracking_code}`
                      : assigningWorkerId === worker.id
                        ? 'Assigning...'
                        : `Assign to ${selectedIssue?.tracking_code || 'Issue'}`}
                  </button>
                </div>
              </article>
            )
          })}
          {!loading && workers.length === 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950 md:col-span-2">
              No Clerk accounts currently have the <strong>worker</strong> role. Assign a user the
              worker role first, then reload this page.
            </div>
          )}
        </div>
      </section>
    </AdminDashboardLayout>
  )
}
