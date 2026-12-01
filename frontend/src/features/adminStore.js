import { apiRequest } from '../api/client'
import { loadLocalIncidents, saveLocalIncidents } from './citizenStore'
import { computePriorityBreakdown } from './priority'
import { loadLocalWorkerTasks } from './workerStore'

const WORKER_STORAGE_KEY = 'civicpulse_worker_tasks_v1'

export const SEEDED_WORKERS = [
  {
    id: 'worker-rd-02',
    display_name: 'Vikram Patel',
    crew_code: 'Crew #RD-02',
    department: 'Roads & Traffic Engineering',
    zone: 'Ward 14 · North & Central',
    phone_hint: 'Active Field Unit',
  },
  {
    id: 'worker-sw-04',
    display_name: 'Ananya Verma',
    crew_code: 'Crew #SW-04',
    department: 'Solid Waste Management',
    zone: 'Ward 14 · Market & Transit',
    phone_hint: 'Active Field Unit',
  },
  {
    id: 'worker-en-03',
    display_name: 'Rohan Deshmukh',
    crew_code: 'Crew #EN-03',
    department: 'Sanitation Enforcement',
    zone: 'Ward 14 · Industrial Perimeter',
    phone_hint: 'Active Field Unit',
  },
  {
    id: 'worker-dr-01',
    display_name: 'Priya Nair',
    crew_code: 'Crew #DR-01',
    department: 'Stormwater & Drainage',
    zone: 'Ward 14 · Low-Lying Sectors',
    phone_hint: 'Active Field Unit',
  },
]

function enrichAdminIncident(item) {
  const createdMs = new Date(item.created_at).getTime()
  const waitingDays =
    item.waiting_days ??
    (Number.isFinite(createdMs)
      ? Math.max(0, Math.round((Date.now() - createdMs) / (24 * 3600 * 1000)))
      : 0)
  const priority = computePriorityBreakdown(
    item.severity || 3,
    item.reporter_count || 1,
    waitingDays
  )
  return {
    ...item,
    waiting_days: waitingDays,
    priority,
  }
}

export function sortAdminIncidents(items) {
  return [...items].map(enrichAdminIncident).sort((a, b) => {
    // Resolved items sink below active queue items; immediate hazards sort first among active
    const aResolved = a.status === 'Resolved'
    const bResolved = b.status === 'Resolved'
    if (aResolved !== bResolved) return aResolved ? 1 : -1

    const aOverride = Boolean(a.override_reason && a.severity === 5)
    const bOverride = Boolean(b.override_reason && b.severity === 5)
    if (aOverride !== bOverride) return aOverride ? -1 : 1

    return b.priority.total - a.priority.total
  })
}

function saveWorkerTasksRaw(tasks) {
  try {
    localStorage.setItem(WORKER_STORAGE_KEY, JSON.stringify(tasks))
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Merges citizen-submitted incidents with worker-updated task states in local demo mode
 * so Citizen -> Admin -> Worker -> Citizen stay synchronized.
 */
export function loadMergedLocalAdminIncidents() {
  const citizenItems = loadLocalIncidents()
  const workerItems = loadLocalWorkerTasks()
  const workerById = new Map(workerItems.map((w) => [w.id, w]))

  const merged = citizenItems.map((cItem) => {
    const wMatch = workerById.get(cItem.id)
    if (!wMatch) return cItem
    // Keep whichever record has the newer updated_at timestamp
    const cTime = new Date(cItem.updated_at || cItem.created_at).getTime()
    const wTime = new Date(wMatch.updated_at || wMatch.created_at).getTime()
    if (wTime > cTime) {
      return {
        ...cItem,
        ...wMatch,
        image_preview_url: cItem.image_preview_url || wMatch.before_image_url || null,
      }
    }
    return cItem
  })

  return sortAdminIncidents(merged)
}

export async function fetchAdminIncidents({ getToken, isClerkMode }) {
  if (isClerkMode && typeof getToken === 'function') {
    try {
      const data = await apiRequest('/admin/incidents?limit=50', { getToken })
      const items = Array.isArray(data) ? data : data?.items || []
      return { source: 'api', items: sortAdminIncidents(items) }
    } catch {
      // Fall back to local merged citizen/worker demo records if backend is offline
    }
  }
  return { source: 'local-demo', items: loadMergedLocalAdminIncidents() }
}

export async function patchAdminIncident({
  incidentId,
  category,
  severity,
  overrideReason,
  getToken,
  isClerkMode,
}) {
  if (isClerkMode && typeof getToken === 'function' && !String(incidentId).startsWith('demo-')) {
    return apiRequest(`/admin/incidents/${incidentId}`, {
      method: 'PATCH',
      body: {
        category,
        severity,
        override_reason: overrideReason || null,
      },
      getToken,
    })
  }

  const nowIso = new Date().toISOString()
  const citizenItems = loadLocalIncidents()
  const updatedCitizen = citizenItems.map((item) => {
    if (item.id !== incidentId) return item
    return {
      ...item,
      category,
      severity,
      override_reason: overrideReason?.trim() || null,
      updated_at: nowIso,
      events: [
        ...(item.events || []),
        {
          id: `aev-${Date.now()}`,
          event_type: 'officer_triage_update',
          old_status: item.status,
          new_status: item.status,
          note: `Ward officer updated triage: Category=${category}, Severity=${severity}/5${
            overrideReason?.trim() ? ` (${overrideReason.trim()})` : ''
          }.`,
          created_at: nowIso,
        },
      ],
    }
  })
  saveLocalIncidents(updatedCitizen)

  const workerItems = loadLocalWorkerTasks()
  const updatedWorker = workerItems.map((w) =>
    w.id === incidentId
      ? {
          ...w,
          category,
          severity,
          override_reason: overrideReason?.trim() || null,
          updated_at: nowIso,
        }
      : w
  )
  saveWorkerTasksRaw(updatedWorker)

  return loadMergedLocalAdminIncidents().find((i) => i.id === incidentId)
}

export async function assignWorkerToIncident({
  incidentId,
  worker,
  department,
  getToken,
  isClerkMode,
}) {
  if (isClerkMode && typeof getToken === 'function' && !String(incidentId).startsWith('demo-')) {
    return apiRequest(`/admin/incidents/${incidentId}/assign`, {
      method: 'POST',
      body: {
        worker_id: worker.id,
        department,
      },
      getToken,
    })
  }

  const nowIso = new Date().toISOString()
  const citizenItems = loadLocalIncidents()
  let assignedRecord = null

  const updatedCitizen = citizenItems.map((item) => {
    if (item.id !== incidentId) return item
    const nextStatus = item.status === 'Reported' ? 'Assigned' : item.status
    const nextRecord = {
      ...item,
      status: nextStatus,
      department,
      assigned_worker: worker.id,
      assigned_worker_name: `${worker.display_name} (${worker.crew_code})`,
      assigned_by: 'Ward Officer (Admin)',
      assigned_at: nowIso,
      updated_at: nowIso,
      events: [
        ...(item.events || []),
        {
          id: `aev-assign-${Date.now()}`,
          event_type: 'assigned',
          old_status: item.status,
          new_status: nextStatus,
          note: `Assigned to ${worker.display_name} (${worker.crew_code}) · ${department}.`,
          created_at: nowIso,
        },
      ],
    }
    assignedRecord = nextRecord
    return nextRecord
  })
  saveLocalIncidents(updatedCitizen)

  // Mirror the newly assigned issue into the Worker Dashboard queue so the worker sees it immediately
  if (assignedRecord) {
    const workerTasks = loadLocalWorkerTasks()
    const existingIdx = workerTasks.findIndex((t) => t.id === assignedRecord.id)
    const workerPayload = {
      ...assignedRecord,
      before_image_url: assignedRecord.image_preview_url || null,
    }
    if (existingIdx >= 0) {
      workerTasks[existingIdx] = { ...workerTasks[existingIdx], ...workerPayload }
    } else {
      workerTasks.unshift(workerPayload)
    }
    saveWorkerTasksRaw(workerTasks)
  }

  return assignedRecord
}

export async function reviewIncidentEvidence({
  incidentId,
  evidenceId,
  decision,
  reason,
  getToken,
  isClerkMode,
}) {
  if (isClerkMode && typeof getToken === 'function' && !String(incidentId).startsWith('demo-')) {
    return apiRequest(`/admin/incidents/${incidentId}/review`, {
      method: 'POST',
      body: {
        evidence_id: evidenceId,
        decision,
        reason,
      },
      getToken,
    })
  }

  const nowIso = new Date().toISOString()
  const nextStatus = decision === 'approve' ? 'Resolved' : 'In Progress'
  const cleanReason = reason?.trim() || (decision === 'approve' ? 'Officer verified resolution.' : 'Reopened for on-site correction.')

  const applyReview = (item) => {
    if (item.id !== incidentId) return item
    return {
      ...item,
      status: nextStatus,
      updated_at: nowIso,
      evidence: item.evidence
        ? {
            ...item.evidence,
            review_state: decision === 'approve' ? 'approved' : 'returned',
            reason:
              decision === 'approve'
                ? item.evidence.reason
                : `Reopened by officer: ${cleanReason}`,
          }
        : null,
      events: [
        ...(item.events || []),
        {
          id: `aev-rev-${Date.now()}`,
          event_type: decision === 'approve' ? 'approved' : 'reopened',
          old_status: item.status,
          new_status: nextStatus,
          note:
            decision === 'approve'
              ? `Ward officer approved resolution: ${cleanReason}`
              : `Ward officer reopened to In Progress: ${cleanReason}`,
          created_at: nowIso,
        },
      ],
    }
  }

  saveLocalIncidents(loadLocalIncidents().map(applyReview))
  saveWorkerTasksRaw(loadLocalWorkerTasks().map(applyReview))

  return loadMergedLocalAdminIncidents().find((i) => i.id === incidentId)
}
