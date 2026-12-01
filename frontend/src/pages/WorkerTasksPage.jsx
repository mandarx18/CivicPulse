import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  MapPin,
  Search,
  ShieldAlert,
  Users,
} from 'lucide-react'
import { WorkerDashboardLayout } from '../components/WorkerDashboardLayout'
import { useCivicAuth } from '../auth/authContext'
import { ISSUE_CATEGORIES, SEVERITY_RUBRIC } from '../features/priority'
import { fetchWorkerTasks } from '../features/workerStore'

const STATUS_BADGE = {
  Assigned: 'border-sky-200 bg-sky-50 text-sky-900',
  'In Progress': 'border-amber-300 bg-amber-50 text-amber-900',
  'Verification Pending': 'border-amber-400 bg-amber-100 text-amber-950',
  Reopened: 'border-red-300 bg-red-50 text-red-900',
  Resolved: 'border-emerald-300 bg-emerald-50 text-emerald-900',
}

const URGENCY_BADGE = {
  Critical: 'border-red-300 bg-red-50 text-red-900',
  High: 'border-amber-300 bg-amber-50 text-amber-900',
  Normal: 'border-emerald-200 bg-emerald-50 text-emerald-900',
}

function getCategoryLabel(categoryId) {
  return ISSUE_CATEGORIES.find((c) => c.id === categoryId)?.label || 'Other Civic Hazard'
}

export function WorkerTasksPage() {
  const { mode, getToken } = useCivicAuth()
  const isClerkMode = mode === 'clerk'

  const [tasks, setTasks] = useState([])
  const [dataSource, setDataSource] = useState('local-demo')
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    let active = true
    fetchWorkerTasks({ getToken, isClerkMode }).then((res) => {
      if (!active) return
      setTasks(res.items)
      setDataSource(res.source)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [getToken, isClerkMode])

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      const matchesStatus = statusFilter === 'All' || task.status === statusFilter
      const q = searchQuery.trim().toLowerCase()
      const matchesSearch =
        !q ||
        task.tracking_code?.toLowerCase().includes(q) ||
        getCategoryLabel(task.category).toLowerCase().includes(q) ||
        task.description?.toLowerCase().includes(q)
      return matchesStatus && matchesSearch
    })
  }, [tasks, statusFilter, searchQuery])

  const kpis = useMemo(() => {
    const total = tasks.length
    const actionable = tasks.filter((t) => t.status === 'Assigned' || t.status === 'In Progress').length
    const critical = tasks.filter((t) => t.priority?.tier === 'Critical' || t.severity === 5).length
    const pendingVerify = tasks.filter((t) => t.status === 'Verification Pending').length
    return { total, actionable, critical, pendingVerify }
  }, [tasks])

  return (
    <WorkerDashboardLayout taskCount={tasks.length}>
      <div className="mb-6 flex flex-col justify-between gap-3 border-b-2 border-[#0E1116] pb-5 sm:flex-row sm:items-end">
        <div>
          <span className="cp-live">
            <i />
            Field Worker Portal · Assigned Tasks
          </span>
          <h1 className="mt-3 text-3xl font-black tracking-tight text-[#0E1116] sm:text-4xl">
            Admin-Assigned <span className="cp-hl">Civic Issues</span>.
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#3A4352]">
            Ranked by urgency (40:30:30 priority &amp; hazard overrides). Select any issue to inspect
            its exact location, urgency breakdown, and submit live camera + GPS proof.
          </p>
        </div>

        <span className="inline-flex items-center rounded-xl border-2 border-[#0E1116] bg-white px-3 py-1.5 font-mono text-xs font-bold text-[#0E1116] shadow-[3px_3px_0_#0E1116]">
          Source: {dataSource === 'api' ? 'Live Node API' : 'Local Demo Queue'}
        </span>
      </div>

      {/* Computed KPI Strip matching Citizen Portal */}
      <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border-2 border-[#0E1116] bg-white p-4">
          <dt className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#566070]">
            Assigned to You
          </dt>
          <dd className="mt-1.5 font-display text-3xl font-black tabular-nums text-[#0E1116]">
            {kpis.total}
          </dd>
        </div>
        <div className="rounded-2xl border-2 border-[#0E1116] bg-[#0E1116] p-4 text-white shadow-[4px_4px_0_#FFD60A]">
          <dt className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#AEB8C6]">
            Action Needed
          </dt>
          <dd className="mt-1.5 font-display text-3xl font-black tabular-nums text-[#FFD60A]">
            {kpis.actionable}
          </dd>
        </div>
        <div className="rounded-2xl border-2 border-[#0E1116] bg-[#FEF2F2] p-4">
          <dt className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#991B1B]">
            Critical Urgency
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
      </dl>

      {/* Filters & Search */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
          role="group"
          aria-label="Filter assigned tasks"
        >
          {['All', 'Assigned', 'In Progress', 'Verification Pending', 'Reopened', 'Resolved'].map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={statusFilter === status}
              onClick={() => setStatusFilter(status)}
              className={`min-h-[44px] shrink-0 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors sm:min-h-[40px] ${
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
          <label htmlFor="worker-search" className="sr-only">
            Search assigned tasks
          </label>
          <input
            id="worker-search"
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
          Loading assigned tasks...
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <p className="font-display text-base font-bold text-navy-900">
            No assigned issues match this filter
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Select &quot;All&quot; or clear your search query to view all tasks assigned by your ward
            officer.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredTasks.map((task) => (
            <Link
              key={task.id}
              to={`/worker/tasks/${task.id}`}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:border-navy-900 hover:shadow-md"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-extrabold text-civic-blue">
                      {task.tracking_code}
                    </span>
                    {task.is_demo && (
                      <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                        DEMO
                      </span>
                    )}
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                      STATUS_BADGE[task.status] || STATUS_BADGE.Assigned
                    }`}
                  >
                    {task.status}
                  </span>
                </div>

                <h2 className="mt-3 font-display text-lg font-bold text-navy-900 group-hover:text-civic-blue">
                  {getCategoryLabel(task.category)}
                </h2>
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                  {task.description}
                </p>

                {/* Urgency & Severity row */}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold ${
                      URGENCY_BADGE[task.priority?.tier] || URGENCY_BADGE.Normal
                    }`}
                  >
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    {task.priority?.tier} Urgency · {task.priority?.total}/100
                  </span>
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] font-semibold text-slate-700">
                    Sev {task.severity}/5 ({SEVERITY_RUBRIC[task.severity]})
                  </span>
                </div>

                {task.override_reason && (
                  <p className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 p-2.5 text-[11px] font-semibold text-red-900">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Hazard Override: {task.override_reason}</span>
                  </p>
                )}

                {task.evidence?.review_state === 'returned' && task.status === 'In Progress' && (
                  <p className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] font-semibold text-amber-950">
                    Resubmission needed: {task.evidence.reason}
                  </p>
                )}
              </div>

              <div className="mt-5 space-y-2 border-t border-slate-100 pt-3.5 text-[11px] text-slate-600">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-mono">
                    <MapPin className="h-3.5 w-3.5 text-civic-blue" aria-hidden="true" />
                    {Number(task.lat).toFixed(4)}, {Number(task.lng).toFixed(4)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    {task.reporter_count} reporters
                  </span>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    Waiting {task.waiting_days}d · {task.department}
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-navy-900 group-hover:text-civic-blue">
                    Open Task
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </WorkerDashboardLayout>
  )
}
