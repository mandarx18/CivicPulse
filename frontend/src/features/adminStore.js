import { apiRequest } from '../api/client'
import { loadLocalIncidents, saveLocalIncidents } from './citizenStore'
import { computePriorityBreakdown } from './priority'
import { validateWardInfo } from './wardInfo'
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

const API_STATUS_TO_UI = {
  new: 'Reported',
  assigned: 'Assigned',
  pending_verify: 'Verification Pending',
  closed: 'Resolved',
  reopened: 'Reopened',
}

const API_CATEGORY_TO_UI = {
  garbage_overflow: 'overflowing_bin',
}

const UI_CATEGORY_TO_API = {
  overflowing_bin: 'garbage_overflow',
}

function adaptApiIncident(issue) {
  const reports = issue.reports || []
  const activeTask = [...(issue.tasks || [])]
    .filter((task) => ['assigned', 'in_progress'].includes(task.status))
    .sort((a, b) => new Date(b.assigned_at).getTime() - new Date(a.assigned_at).getTime())[0]
  const latestVerification = [...(issue.verifications || [])]
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    .at(-1)
  const evidence = latestVerification
    ? {
        id: latestVerification.id,
        verdict: latestVerification.verdict
          ? `${latestVerification.verdict[0].toUpperCase()}${latestVerification.verdict.slice(1)}`
          : 'Pending',
        reason: latestVerification.reason,
        same_place: latestVerification.same_place,
        issue_resolved: latestVerification.issue_resolved,
        confidence: latestVerification.confidence,
        distance_from_incident_m:
          latestVerification.gps_distance_m !== null &&
          latestVerification.gps_distance_m !== undefined
            ? Math.round(latestVerification.gps_distance_m)
            : null,
        after_image_url: latestVerification.afterPhotoUrl || null,
        after_image_fallback_url: latestVerification.afterPhotoFallbackUrl || null,
        captured_at: latestVerification.created_at,
      }
    : null
  const report = reports[0]
  return {
    ...issue,
    tracking_code: report?.ticket_token || `CP-${String(issue.id).slice(0, 8).toUpperCase()}`,
    category: API_CATEGORY_TO_UI[issue.category] || issue.category,
    status: API_STATUS_TO_UI[issue.status] || issue.status,
    reporter_count: issue.report_count || reports.length || 1,
    description: report?.description || issue.ai_reason,
    image_preview_url: issue.beforePhotoUrl || null,
    image_fallback_url: issue.beforePhotoFallbackUrl || null,
    evidence,
    assigned_worker: activeTask?.worker_id || null,
    assigned_worker_name: activeTask?.worker?.name || null,
    assigned_at: activeTask?.assigned_at || null,
    ward_name_or_number: issue.ward_name_or_number ?? null,
    ward_incharge: issue.ward_incharge ?? null,
    ward_incharge_photo_url: issue.wardInchargePhotoUrl ?? null,
    isOverdue: typeof issue.isOverdue === 'boolean' ? issue.isOverdue : undefined,
    daysPending: typeof issue.daysPending === 'number' ? issue.daysPending : undefined,
    overdueSince: issue.overdueSince ?? issue.overdue_since ?? null,
    accountabilityShareCount: Number(
      issue.accountabilityShareCount ?? issue.accountability_share_count ?? 0
    ),
    accountability: issue.accountability ?? null,
  }
}

function adaptApiWorker(worker) {
  return {
    id: worker.id,
    display_name: worker.name || 'Field Worker',
    crew_code: worker.ward || 'Municipal Crew',
    department: 'Municipal Field Operations',
    zone: worker.ward || 'Ward not assigned',
    phone_hint: worker.phone || 'No phone provided',
  }
}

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
        ward_name_or_number:
          wMatch.ward_name_or_number !== undefined
            ? wMatch.ward_name_or_number
            : (cItem.ward_name_or_number ?? null),
        ward_incharge:
          wMatch.ward_incharge !== undefined
            ? wMatch.ward_incharge
            : (cItem.ward_incharge ?? null),
        image_preview_url: cItem.image_preview_url || wMatch.before_image_url || null,
      }
    }
    return {
      ...cItem,
      ward_name_or_number: cItem.ward_name_or_number ?? null,
      ward_incharge: cItem.ward_incharge ?? null,
    }
  })

  return sortAdminIncidents(merged)
}

export async function fetchAdminIncidents({ getToken, isClerkMode }) {
  if (isClerkMode && typeof getToken === 'function') {
    try {
      const data = await apiRequest('/admin/issues', { getToken })
      const items = (Array.isArray(data) ? data : data?.items || []).map(adaptApiIncident)
      return { source: 'api', items: sortAdminIncidents(items) }
    } catch (error) {
      console.error('Could not load live admin issues:', error)
      return { source: 'api-error', items: [], error: error.message }
    }
  }
  return { source: 'local-demo', items: loadMergedLocalAdminIncidents() }
}

export async function fetchAdminWorkers({ getToken, isClerkMode }) {
  if (isClerkMode && typeof getToken === 'function') {
    try {
      const data = await apiRequest('/admin/workers', { getToken })
      return { source: 'api', items: (Array.isArray(data) ? data : []).map(adaptApiWorker) }
    } catch (error) {
      console.error('Could not load live workers:', error)
      return { source: 'api-error', items: [] }
    }
  }
  return { source: 'local-demo', items: SEEDED_WORKERS }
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
    return apiRequest(`/admin/issues/${incidentId}/classification`, {
      method: 'PATCH',
      body: {
        category: UI_CATEGORY_TO_API[category] || category,
        severity,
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
    return apiRequest(`/admin/issues/${incidentId}/assign`, {
      method: 'POST',
      body: {
        workerId: worker.id,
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
    return apiRequest(`/admin/issues/${incidentId}/review`, {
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
  const nextStatus = decision === 'approve' ? 'Resolved' : 'Reopened'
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

function updateLocalWardInfo({ incidentId, wardId = null, wardNameOrNumber, wardIncharge, note, eventType }) {
  const nowIso = new Date().toISOString()
  const applyWard = (item) => {
    if (item.id !== incidentId) return item
    return {
      ...item,
      ward_id: wardId,
      ward_name_or_number: wardNameOrNumber,
      ward_incharge: wardIncharge,
      updated_at: nowIso,
      events: [
        ...(item.events || []),
        {
          id: `aev-ward-${Date.now()}`,
          event_type: eventType,
          old_status: item.status,
          new_status: item.status,
          note,
          created_at: nowIso,
        },
      ],
    }
  }

  saveLocalIncidents(loadLocalIncidents().map(applyWard))
  saveWorkerTasksRaw(loadLocalWorkerTasks().map(applyWard))
  return loadMergedLocalAdminIncidents().find((i) => i.id === incidentId)
}

export async function saveIssueWardInfo({
  incidentId,
  wardId = null,
  wardNameOrNumber,
  wardIncharge,
  isEdit = false,
  getToken,
  isClerkMode,
}) {
  const { valid, errors, values } = validateWardInfo({ wardNameOrNumber, wardIncharge })
  if (!valid) {
    throw new Error(errors.ward_name_or_number || errors.ward_incharge || 'Invalid ward info.')
  }

  if (isClerkMode && typeof getToken === 'function' && !String(incidentId).startsWith('demo-')) {
    return apiRequest(`/admin/issues/${incidentId}/ward-info`, {
      method: isEdit ? 'PUT' : 'POST',
      body: {
        ...values,
        ...(wardId ? { ward_id: wardId } : { ward_id: null }),
      },
      getToken,
    })
  }

  return updateLocalWardInfo({
    incidentId,
    wardId,
    wardNameOrNumber: values.ward_name_or_number,
    wardIncharge: values.ward_incharge,
    eventType: isEdit ? 'ward_info_updated' : 'ward_info_added',
    note: `${isEdit ? 'Updated' : 'Added'} ward info: ${values.ward_name_or_number} (In-charge: ${values.ward_incharge}).`,
  })
}

export async function deleteIssueWardInfo({ incidentId, getToken, isClerkMode }) {
  if (isClerkMode && typeof getToken === 'function' && !String(incidentId).startsWith('demo-')) {
    return apiRequest(`/admin/issues/${incidentId}/ward-info`, {
      method: 'DELETE',
      getToken,
    })
  }

  return updateLocalWardInfo({
    incidentId,
    wardNameOrNumber: null,
    wardIncharge: null,
    eventType: 'ward_info_deleted',
    note: 'Removed ward info assignment from issue.',
  })
}

const WARDS_STORAGE_KEY = 'civicpulse_wards_v1'

function loadLocalWards() {
  try {
    const raw = localStorage.getItem(WARDS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveLocalWards(items) {
  try {
    localStorage.setItem(WARDS_STORAGE_KEY, JSON.stringify(items))
  } catch {
    // Ignore storage quota issues
  }
}

export async function fetchAdminWards({ getToken, isClerkMode }) {
  if (isClerkMode && typeof getToken === 'function') {
    const data = await apiRequest('/admin/wards', { getToken })
    return { source: 'api', items: Array.isArray(data) ? data : [] }
  }
  return { source: 'local-demo', items: loadLocalWards() }
}

function wardPhotoToPreviewUrl(file) {
  return new Promise((resolve) => {
    if (!file) {
      resolve(null)
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const val = typeof reader.result === 'string' ? reader.result : null
      resolve(val && val.length < 450000 ? val : null)
    }
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(file)
  })
}

export async function createAdminWard({
  wardNameOrNumber,
  wardIncharge,
  photoFile = null,
  getToken,
  isClerkMode,
}) {
  const { valid, errors, values } = validateWardInfo({ wardNameOrNumber, wardIncharge })
  if (!valid) {
    throw new Error(errors.ward_name_or_number || errors.ward_incharge || 'Invalid ward info.')
  }

  if (isClerkMode && typeof getToken === 'function') {
    let body = values
    if (photoFile) {
      const formData = new FormData()
      formData.append('ward_name_or_number', values.ward_name_or_number)
      formData.append('ward_incharge', values.ward_incharge)
      formData.append('photo', photoFile)
      body = formData
    }
    return apiRequest('/admin/wards', {
      method: 'POST',
      body,
      getToken,
    })
  }

  const nowIso = new Date().toISOString()
  const previewUrl = await wardPhotoToPreviewUrl(photoFile)
  const isMeeraDemo = values.ward_incharge.toLowerCase() === 'meera nair'
  const record = {
    id: `demo-ward-${Date.now()}`,
    ...values,
    ward_incharge_photo_url: previewUrl || (isMeeraDemo ? '/share/ward/default-photo' : null),
    created_at: nowIso,
    updated_at: nowIso,
  }
  saveLocalWards([record, ...loadLocalWards()])
  return record
}

export async function updateAdminWard({
  wardId,
  wardNameOrNumber,
  wardIncharge,
  photoFile = null,
  removePhoto = false,
  getToken,
  isClerkMode,
}) {
  const { valid, errors, values } = validateWardInfo({ wardNameOrNumber, wardIncharge })
  if (!valid) {
    throw new Error(errors.ward_name_or_number || errors.ward_incharge || 'Invalid ward info.')
  }

  if (isClerkMode && typeof getToken === 'function' && !String(wardId).startsWith('demo-')) {
    let body = { ...values, ...(removePhoto ? { removePhoto: true } : {}) }
    if (photoFile) {
      const formData = new FormData()
      formData.append('ward_name_or_number', values.ward_name_or_number)
      formData.append('ward_incharge', values.ward_incharge)
      formData.append('photo', photoFile)
      body = formData
    }
    return apiRequest(`/admin/wards/${wardId}`, {
      method: 'PUT',
      body,
      getToken,
    })
  }

  const nowIso = new Date().toISOString()
  const previewUrl = await wardPhotoToPreviewUrl(photoFile)
  const updated = loadLocalWards().map((item) => {
    if (item.id !== wardId) return item
    let nextPhoto = item.ward_incharge_photo_url || null
    if (previewUrl) nextPhoto = previewUrl
    else if (removePhoto) nextPhoto = null
    return { ...item, ...values, ward_incharge_photo_url: nextPhoto, updated_at: nowIso }
  })
  saveLocalWards(updated)
  return updated.find((item) => item.id === wardId) || null
}

export async function deleteAdminWard({ wardId, getToken, isClerkMode }) {
  if (isClerkMode && typeof getToken === 'function' && !String(wardId).startsWith('demo-')) {
    return apiRequest(`/admin/wards/${wardId}`, {
      method: 'DELETE',
      getToken,
    })
  }

  const remaining = loadLocalWards().filter((item) => item.id !== wardId)
  saveLocalWards(remaining)
  return { deleted: true, id: wardId }
}
